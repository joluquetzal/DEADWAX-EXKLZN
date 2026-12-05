import { expect, test, type Page } from '@playwright/test';
import { FAIL_ID, colorFor, defaultShop, installFakes } from './fakes';

// ------------------------------------------------------------------ helpers

const statusText = (page: Page) => page.locator('.status [role=status]');
const statusBtn = (page: Page) => page.locator('.status-btn');
const caption = (page: Page) => page.locator('.cap-title');

const idOf = (title: string): string => {
  for (const pl of defaultShop()) for (const it of pl.items) if (it.title === title) return it.videoId;
  throw new Error(`no fixture track "${title}"`);
};

type Call = [string, string];
const ytCalls = (page: Page) => page.evaluate(() => (window as unknown as { __yt?: { calls: Call[] } }).__yt?.calls ?? []);
const plays = async (page: Page) => (await ytCalls(page)).filter((c) => c[0] === 'play').map((c) => c[1]);
const cues = async (page: Page) => (await ytCalls(page)).filter((c) => c[0] === 'cue').map((c) => c[1]);

async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  // Loading renders every crate as it arrives; slow under parallel headless runs.
  await expect(statusText(page)).toContainText('3 crates', { timeout: 30_000 });
}

function crate(page: Page, name: string) {
  return page.getByRole('button', { name: new RegExp(`^Open the ${name} crate`) }).first();
}

async function openCrate(page: Page, name: string): Promise<void> {
  await crate(page, name).click();
  // The pill shows the last crate's name before it opens; pressed = open (opening clears a dig).
  await expect(page.locator('.seg-open')).toHaveText(name);
  await expect(page.locator('.seg-open')).toHaveAttribute('aria-pressed', 'true');
}

function spine(page: Page, title: string) {
  return page.getByRole('button', { name: new RegExp(`(^Pull out |^)${title} by `) }).first();
}

/** Pick a spine and wait until the record is out and playing. */
async function play(page: Page, title: string): Promise<void> {
  await spine(page, title).click();
  await expect(caption(page)).toHaveText(title);
  await expect(statusText(page)).toContainText('On the platter');
  await expect.poll(() => plays(page)).toContain(idOf(title));
}

/** Keys go to the shop, not to a focused button or field. */
async function unfocus(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

function wallRgb(hex: string): string {
  const base = [0xec, 0xe6, 0xda];
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${base.map((v, i) => Math.round(v + (c[i] - v) * 0.72)).join(', ')})`;
}

// ------------------------------------------------------------------ signed out

test.describe('signed out', () => {
  test('shows the sample shop and the "Open the shop" card', async ({ page }) => {
    await installFakes(page);
    await page.goto('/');
    await expect(page.locator('.card-title')).toHaveText('Open the shop');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await expect(statusText(page)).toContainText('sample playlists');
    await expect(crate(page, 'Late Night Drive')).toBeVisible();
  });

  test('a closed sign-in popup is reported on the card', async ({ page }) => {
    await installFakes(page);
    await page.addInitScript(() => {
      (window as unknown as { __gis: object }).__gis = { requests: 0, deny: true };
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Sign in with Google' }).click();
    await expect(page.locator('.card-error')).toContainText('sign-in window was closed');
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  });
});

// ------------------------------------------------------------------ loading

test.describe('crates from YouTube', () => {
  test('sign-in loads every playlist with pages, skips empty ones', async ({ page }) => {
    const fake = await installFakes(page);
    await signIn(page);
    await expect(page.locator('.card')).toBeHidden();
    for (const name of ['Late Night', 'Long Haul', 'Duo']) await expect(crate(page, name)).toBeVisible();
    await expect(crate(page, 'Empty One')).toHaveCount(0);
    // 260 songs at 50 per page = 6 pages.
    expect(fake.apiCalls.filter((c) => c === 'playlistItems:PLlong')).toHaveLength(6);
    // The first crate's front record is on the wall, paused.
    await expect(caption(page)).toHaveText('Neon Static');
    await expect(statusText(page)).toContainText('Needle up');
  });

  test('crates are cached: a reload opens the shop without signing in', async ({ page }) => {
    const fake = await installFakes(page);
    await signIn(page);
    const calls = fake.apiCalls.length;
    await page.reload();
    await expect(statusText(page)).toContainText('3 crates');
    await expect(crate(page, 'Duo')).toBeVisible();
    expect(fake.apiCalls.length).toBe(calls);
    expect(await page.evaluate(() => (window as unknown as { __gis?: { requests: number } }).__gis?.requests ?? 0)).toBe(0);
  });

  test('refresh picks up a new playlist and keeps the record playing', async ({ page }) => {
    const fake = await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Duo');
    await play(page, 'Second of Two');
    fake.shop.push({ id: 'PLnew', title: 'Fresh Picks', items: [{ videoId: 'vFRESH00001', title: 'Brand New', channel: 'New - Topic' }] });
    await statusBtn(page).click();
    await expect(statusText(page)).toContainText('4 crates', { timeout: 30_000 });
    await expect(caption(page)).toHaveText('Second of Two');
    await expect(statusText(page)).toContainText('On the platter');
    await page.keyboard.press('Escape');
    await expect(crate(page, 'Fresh Picks')).toBeVisible();
  });

  test('an expired sign-in asks to sign in again, then refreshes', async ({ page }) => {
    const fake = await installFakes(page);
    await signIn(page);
    fake.expired = true;
    await statusBtn(page).click();
    await expect(statusText(page)).toContainText('expired');
    await expect(statusBtn(page)).toHaveText('Sign in again');
    fake.expired = false;
    await statusBtn(page).click();
    await expect(statusText(page)).toContainText('3 crates');
  });
});

// ------------------------------------------------------------------ playing

test.describe('playing records', () => {
  test('opening a crate puts its front record up; picking a spine plays it in the album colour', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(spine(page, 'Deleted video')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('.sp.sold')).toHaveCount(1);
    await play(page, 'Slow Lanes');
    await expect(page.locator('.shop')).toHaveCSS('background-color', wallRgb(colorFor(idOf('Slow Lanes'))));
    await expect(page.locator('.cover-art')).toHaveCSS('background-image', /i\.ytimg\.com/);
  });

  test('cover, button and Space toggle play / pause', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Duo');
    await play(page, 'First of Two');
    await page.locator('.cover').click();
    await expect(statusText(page)).toContainText('Needle up');
    await page.locator('.stb-play').click();
    await expect(statusText(page)).toContainText('On the platter');
    await page.keyboard.press('Space');
    await expect(statusText(page)).toContainText('Needle up');
  });

  test('Space on a focused button only toggles (does not also press the button)', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Duo');
    await play(page, 'First of Two');
    await page.getByRole('button', { name: 'Next record' }).focus();
    await page.keyboard.press('Space');
    await expect(statusText(page)).toContainText('Needle up');
    await page.waitForTimeout(2500);
    await expect(caption(page)).toHaveText('First of Two');
  });

  test('next / previous walk the crate and skip sold-out records', async ({ page }) => {
    await installFakes(page, { failIds: [] });
    await signIn(page);
    await openCrate(page, 'Late Night');
    await play(page, 'Neon Static');
    await page.keyboard.press('ArrowRight'); // skips "Deleted video"
    await expect(caption(page)).toHaveText('Blocked Song');
    await expect(statusText(page)).toContainText('On the platter');
    await page.keyboard.press('ArrowLeft');
    await expect(caption(page)).toHaveText('Neon Static');
    await expect(statusText(page)).toContainText('On the platter');
    await page.getByRole('button', { name: 'Previous record' }).click(); // wraps to the end
    await expect(caption(page)).toHaveText('Rearview');
  });

  test('when a song ends the next one goes up and plays', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await play(page, 'Tunnel Light');
    await page.evaluate(() => (window as unknown as { __yt: { player: { end(): void } } }).__yt.player.end());
    await expect(caption(page)).toHaveText('Rearview');
    await expect.poll(() => plays(page)).toContain(idOf('Rearview'));
  });

  test('a record YouTube refuses is marked SOLD OUT, remembered and skipped', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await spine(page, 'Blocked Song').click();
    await expect(caption(page)).toHaveText('Slow Lanes');
    await expect(statusText(page)).toContainText('On the platter');
    await expect(spine(page, 'Blocked Song')).toHaveAttribute('aria-disabled', 'true');
    expect(await page.evaluate(() => localStorage.getItem('crate-digger.unplayable.v2'))).toContain(FAIL_ID);
    await page.reload();
    await openCrate(page, 'Late Night');
    await expect(page.locator('.sp.sold')).toHaveCount(2);
  });

  test('a block enforced a few seconds into a song (error 150) marks it SOLD OUT and moves on', async ({ page }) => {
    await installFakes(page, { failAfterPlaying: { [idOf('Slow Lanes')]: 150 } });
    await signIn(page);
    await openCrate(page, 'Late Night');
    // It plays briefly, then fails: only the outcome is checked (the moment in between is too short to catch reliably).
    await spine(page, 'Slow Lanes').click();
    await expect.poll(() => plays(page)).toContain(idOf('Slow Lanes'));
    await expect(caption(page)).toHaveText('Tunnel Light');
    await expect(statusText(page)).toContainText('skipped "Slow Lanes": blocked outside YouTube (error 150)');
    await expect(spine(page, 'Slow Lanes')).toHaveAttribute('aria-disabled', 'true');
    expect(await page.evaluate(() => localStorage.getItem('crate-digger.unplayable.v2'))).toContain(idOf('Slow Lanes'));
  });

  test('a passing player error (5) skips the song once but does not mark it SOLD OUT', async ({ page }) => {
    await installFakes(page, { failAfterPlaying: { [idOf('Slow Lanes')]: 5 } });
    await signIn(page);
    await openCrate(page, 'Late Night');
    await spine(page, 'Slow Lanes').click();
    await expect.poll(() => plays(page)).toContain(idOf('Slow Lanes'));
    await expect(caption(page)).toHaveText('Tunnel Light');
    await expect(statusText(page)).toContainText('YouTube player error 5');
    await expect(spine(page, 'Slow Lanes')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await page.evaluate(() => localStorage.getItem('crate-digger.unplayable.v2') ?? '')).not.toContain(idOf('Slow Lanes'));
  });

  test('when the player keeps failing, it stops skipping and says why', async ({ page }) => {
    const ids = ['Neon Static', 'Slow Lanes', 'Tunnel Light', 'Rearview'].map(idOf);
    await installFakes(page, { failIds: [], failAfterPlaying: Object.fromEntries(ids.map((id) => [id, 5])) });
    await signIn(page);
    await openCrate(page, 'Late Night');
    await spine(page, 'Slow Lanes').click();
    await expect(statusText(page)).toContainText('keeps failing', { timeout: 20_000 });
    await expect(statusText(page)).toContainText('Needle up');
    const before = (await plays(page)).length;
    await page.waitForTimeout(3000);
    expect((await plays(page)).length).toBe(before); // no endless skipping
    await expect(page.locator('.sp.sold')).toHaveCount(1); // only the deleted video
  });

  test('old SOLD OUT marks from v1 are cleared so those songs get another chance', async ({ page }) => {
    await installFakes(page);
    await page.addInitScript((id) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem('crate-digger.unplayable.v1', JSON.stringify([id]));
        sessionStorage.setItem('seeded', '1');
      }
    }, idOf('Slow Lanes'));
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(spine(page, 'Slow Lanes')).not.toHaveAttribute('aria-disabled', 'true');
    expect(await page.evaluate(() => localStorage.getItem('crate-digger.unplayable.v1'))).toBeNull();
  });

  test('playback keeps going while browsing other crates', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Duo');
    await play(page, 'Second of Two');
    const pausesBefore = (await ytCalls(page)).filter((c) => c[0] === 'pause').length;
    await page.keyboard.press('Escape');
    await openCrate(page, 'Late Night');
    await page.waitForTimeout(1500);
    await expect(caption(page)).toHaveText('Second of Two');
    await expect(statusText(page)).toContainText('On the platter');
    expect((await ytCalls(page)).filter((c) => c[0] === 'pause').length).toBe(pausesBefore);
  });

  test('the last record comes back paused after a reload', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await play(page, 'Rearview');
    await page.reload();
    await expect(caption(page)).toHaveText('Rearview');
    await expect(statusText(page)).toContainText('Needle up');
    await expect.poll(() => cues(page)).toContain(idOf('Rearview'));
    expect(await plays(page)).toHaveLength(0);
    await expect(page.locator('.seg-open')).toHaveText('Late Night');
  });

  test('a spine picked while the front record is still going up is played, not dropped', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await crate(page, 'Duo').click();
    await expect(page.locator('.seg-open')).toHaveText('Duo');
    // Immediately, while "First of Two" is still being put up:
    await spine(page, 'Second of Two').click({ force: true });
    await expect(caption(page)).toHaveText('Second of Two');
    await expect(statusText(page)).toContainText('On the platter');
    await expect.poll(() => plays(page)).toContain(idOf('Second of Two'));
  });

  test('double-clicking a crate opens it once', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    // Count cover flips (flA <-> flB): the deck skips a repeated cue, so cues alone can't tell.
    await page.evaluate(() => {
      const w = window as unknown as { __flips: number };
      w.__flips = 0;
      const cover = document.querySelector('.cover')!;
      let last = cover.className;
      new MutationObserver(() => {
        if (cover.className !== last) w.__flips++;
        last = cover.className;
      }).observe(cover, { attributes: true, attributeFilter: ['class'] });
    });
    await crate(page, 'Duo').dblclick();
    await expect(page.locator('.seg-open')).toHaveText('Duo');
    await expect(caption(page)).toHaveText('First of Two');
    await page.waitForTimeout(3000);
    expect(await page.evaluate(() => (window as unknown as { __flips: number }).__flips)).toBe(1);
  });
});

// ------------------------------------------------------------------ finding

test.describe('finding crates and songs', () => {
  test('crate tabs show only that letter; empty letters are disabled; ALL brings everything back', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    const tabL = page.getByRole('button', { name: 'Crates starting with L, 2' });
    await expect(tabL).toBeVisible();
    await expect(page.getByRole('button', { name: 'No crates starting with Q' })).toBeDisabled();
    await tabL.click();
    await expect(tabL).toHaveAttribute('aria-pressed', 'true');
    await expect(crate(page, 'Late Night')).toBeVisible();
    await expect(crate(page, 'Long Haul')).toBeVisible();
    await expect(crate(page, 'Duo')).toHaveCount(0);
    await page.getByRole('button', { name: /^All crates/ }).click();
    await expect(crate(page, 'Duo')).toBeVisible();
  });

  test('typing anywhere digs through crates; Enter opens the first match; Esc clears', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await unfocus(page);
    await page.keyboard.type('long');
    await expect(page.locator('.dig')).toBeVisible();
    await expect(page.locator('#dig')).toHaveValue('long');
    await expect(crate(page, 'Long Haul')).toBeVisible();
    await expect(crate(page, 'Late Night')).toHaveCount(0);
    await expect(page.locator('.dig-count')).toContainText('1 of 3 crates');
    await page.keyboard.press('Escape');
    await expect(page.locator('.dig')).toBeHidden();
    await expect(crate(page, 'Late Night')).toBeVisible();
    await page.keyboard.type('du');
    await page.keyboard.press('Enter');
    await expect(page.locator('.seg-open')).toHaveText('Duo');
  });

  test('a dig with no match says so', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await unfocus(page);
    await page.keyboard.type('zzz');
    await expect(page.locator('.empty-note')).toHaveText('nothing in the bins for "zzz"');
  });

  test('song letters by title and by artist, on the crate lip', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await page.getByRole('button', { name: 'Songs titled starting with S' }).click();
    await expect(spine(page, 'Slow Lanes')).toBeVisible();
    await expect(spine(page, 'Tunnel Light')).toHaveCount(0);
    await page.getByRole('button', { name: 'by artist', exact: true }).click();
    await expect(spine(page, 'Tunnel Light')).toBeVisible(); // the letter resets
    await page.getByRole('button', { name: 'Songs by artists starting with L' }).click(); // "Label - Topic"
    await expect(spine(page, 'Blocked Song')).toBeVisible();
    await expect(spine(page, 'Slow Lanes')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Songs by artists starting with Z' })).toBeDisabled();
  });

  test('digging inside a crate finds songs by title or artist; Enter plays the first', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(caption(page)).toHaveText('Neon Static');
    await unfocus(page);
    await page.keyboard.type('tun');
    await expect(spine(page, 'Tunnel Light')).toBeVisible();
    await expect(spine(page, 'Rearview')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(caption(page)).toHaveText('Tunnel Light');
    await expect(statusText(page)).toContainText('On the platter');
  });

  test('Space still plays and pauses when nothing is being typed', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Duo');
    await play(page, 'Second of Two');
    await unfocus(page);
    await page.keyboard.press('Space');
    await expect(statusText(page)).toContainText('Needle up');
    await expect(page.locator('.dig')).toBeHidden();
  });
});

// ------------------------------------------------------------------ the crate view

test.describe('the crate view', () => {
  const front = (page: Page) => page.locator('.cv-pick');
  const tag = (page: Page) => page.locator('.cv-tag');
  const capRow = (page: Page) => page.locator('.cap-row');
  const endSong = (page: Page) => page.evaluate(() => (window as unknown as { __yt: { player: { end(): void } } }).__yt.player.end());

  test('Covers brings in the crate; scrolling and arrows flip it; Esc goes back to the shelf', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(caption(page)).toHaveText('Neon Static');
    await page.getByRole('button', { name: 'Covers', exact: true }).click();
    await expect(page.locator('.duct')).toHaveText('Late Night');
    await expect(front(page)).toHaveAccessibleName(/^Play Neon Static by /);
    // 6 songs, 5 albums: "Underpass" and "Underpass (Deluxe Edition)" are one.
    await expect(tag(page)).toHaveText('1 of 5');
    await expect(spine(page, 'Slow Lanes')).toBeHidden();

    // The player stays whole, inside the window and uncovered.
    const box = (await page.locator('.player-slot').boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.player-slot'), {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    });
    expect(onTop).toBe(true);

    await page.mouse.move(vp.width * 0.6, vp.height * 0.4);
    await page.mouse.wheel(0, 120);
    await expect(tag(page)).toHaveText(/^2 of /);
    await expect(front(page)).not.toHaveAccessibleName(/Neon Static/);
    await unfocus(page);
    await page.keyboard.press('ArrowUp');
    await expect(tag(page)).toHaveText(/^1 of /);
    await expect(front(page)).toHaveAccessibleName(/^Play Neon Static by /);
    // Fast: several records at once land where they should.
    for (let i = 0; i < 7; i++) await page.mouse.wheel(0, 120);
    await expect(tag(page)).toHaveText('3 of 5');

    await page.keyboard.press('Escape');
    await expect(spine(page, 'Slow Lanes')).toBeVisible();
    await expect(page.locator('.crate-view')).toBeHidden();
    await expect(page.locator('.seg-open')).toHaveText('Late Night'); // still in the crate
  });

  test('digging in the crate view finds albums by their songs; the album plays its songs and stops at its end', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(caption(page)).toHaveText('Neon Static');
    await page.getByRole('button', { name: 'Covers', exact: true }).click();
    await expect(front(page)).toHaveAccessibleName(/^Play Neon Static by /);
    await unfocus(page);
    await page.keyboard.type('tun');
    await expect(page.locator('.dig')).toBeVisible();
    await expect(tag(page)).toHaveText('1 of 1');
    await expect(front(page)).toHaveAccessibleName(/^Play Underpass by Artist 3/);
    await expect(front(page)).toContainText('2 songs');
    const note = (await page.locator('.dig').boundingBox())!;
    const crateBox = (await page.locator('.cv-crate').boundingBox())!;
    expect(note.y).toBeGreaterThan(crateBox.y + crateBox.height - 8);

    // The album starts at its first song in the crate…
    await front(page).click();
    await expect(caption(page)).toHaveText('Slow Lanes');
    await expect(capRow(page)).toContainText('1 of 2 on Underpass');
    await expect(statusText(page)).toContainText('On the platter');
    await expect.poll(() => plays(page)).toContain(idOf('Slow Lanes'));
    // …goes on to the next one…
    await endSong(page);
    await expect(caption(page)).toHaveText('Tunnel Light');
    await expect(capRow(page)).toContainText('2 of 2 on Underpass');
    await expect.poll(() => plays(page)).toContain(idOf('Tunnel Light'));
    // …and stops at its end instead of going on through the crate.
    await endSong(page);
    await expect(statusText(page)).toContainText('end of "Underpass"');
    await expect(caption(page)).toHaveText('Tunnel Light');
    await expect(statusText(page)).toContainText('Needle up');
  });

  test('liner notes list the front album\'s songs in the crate; a song there plays the album from it', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Late Night');
    await expect(caption(page)).toHaveText('Neon Static');
    await page.getByRole('button', { name: 'Covers', exact: true }).click();
    const liner = page.locator('.liner');
    await expect(liner).toBeVisible();
    await expect(caption(page)).toBeHidden(); // the liner notes take its place
    await expect(liner.locator('.ln-album')).toHaveText('Neon Static'); // a single
    await expect(liner.locator('.ln-count')).toHaveText('single');
    await expect(liner.locator('.ln-now')).toHaveText('needle up · Neon Static');

    // Flip to the album: its two songs (both editions) are listed.
    await page.mouse.move(800, 300);
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 120);
    await expect(front(page)).toHaveAccessibleName(/^Play Underpass by /);
    await expect(liner.locator('.ln-album')).toHaveText('Underpass');
    await expect(liner.locator('.ln-count')).toHaveText('2 songs');
    await expect(liner.locator('.ln-ti')).toHaveText(['Slow Lanes', 'Tunnel Light']);

    await page.getByRole('button', { name: 'Play Underpass from Tunnel Light' }).click();
    await expect(liner.locator('.ln-now')).toHaveText('now playing · Tunnel Light');
    await expect(liner.locator('.ln-row.on .ln-ti')).toHaveText('Tunnel Light');
    await expect.poll(() => plays(page)).toContain(idOf('Tunnel Light'));
    await expect(capRow(page)).toContainText('2 of 2 on Underpass');
    // The last song of the album: it stops after it.
    await endSong(page);
    await expect(statusText(page)).toContainText('end of "Underpass"');
  });
});

// ------------------------------------------------------------------ the floor

test.describe('the floor', () => {
  test('a long crate keeps only nearby spines in the page and scrolls', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Long Haul');
    const mounted = await page.locator('.sp').count();
    expect(mounted).toBeGreaterThan(10);
    expect(mounted).toBeLessThan(90);
    await expect(spine(page, 'Long Song 120')).toHaveCount(0);
    await page.mouse.move(800, 880);
    for (let i = 0; i < 25; i++) await page.mouse.wheel(0, 300);
    await expect(spine(page, 'Long Song 120')).toHaveCount(1);
    await play(page, 'Long Song 120');
  });

  test('dragging the floor does not pick the spine under the pointer', async ({ page }) => {
    await installFakes(page);
    await signIn(page);
    await openCrate(page, 'Long Haul');
    await expect(caption(page)).toHaveText('Long Song 0');
    const box = (await spine(page, 'Long Song 8').boundingBox())!;
    const y = box.y + 60;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - i * 30, y);
    await page.mouse.up();
    await page.waitForTimeout(2000);
    await expect(caption(page)).toHaveText('Long Song 0');
  });

  test('the player is never shown smaller than 200×200, nor covered, nor over the record', async ({ page }) => {
    await installFakes(page);
    for (const [w, h] of [[1600, 1000], [1280, 720], [1366, 640], [1100, 900], [1280, 1024]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/');
      const box = (await page.locator('.player-slot').boundingBox())!;
      expect(box.width, `${w}×${h} width`).toBeGreaterThanOrEqual(199.5);
      expect(box.height, `${w}×${h} height`).toBeGreaterThanOrEqual(199.5);
      const panel = (await page.locator('.panel').boundingBox())!;
      const disc = (await page.locator('.discb').boundingBox())!;
      expect(panel.x, `${w}×${h} panel right of the record`).toBeGreaterThanOrEqual(disc.x + disc.width);
      const onTop = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.player-slot'), {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
      });
      expect(onTop, `${w}×${h} uncovered`).toBe(true);
      expect(box.x + box.width, `${w}×${h} inside the window`).toBeLessThanOrEqual(w);
      expect(box.y + box.height, `${w}×${h} inside the window`).toBeLessThanOrEqual(h);
    }
  });
});
