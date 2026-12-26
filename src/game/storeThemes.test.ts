import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BOARD_THEMES,
  DEFAULT_THEME_ID,
  getOwnedThemeCatalog,
  isThemeOwned,
  sortStoreThemes,
} from './storeCatalog';
import { buildPreviewBootstrapState } from '../services/preview/previewMode';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf-8');
}

test('sortStoreThemes puts unbought themes first in original order and owned themes last including free Midnight', () => {
  // Fresh player: only default Midnight owned
  assert.deepEqual(
    sortStoreThemes(['midnight']).map((t) => t.id),
    ['neon', 'sunset', 'ocean', 'midnight']
  );

  // Even if ownedThemes array is empty, Midnight still counts as owned at the end
  assert.deepEqual(
    sortStoreThemes([]).map((t) => t.id),
    ['neon', 'sunset', 'ocean', 'midnight']
  );

  // Player owns Midnight + Ocean (matches Preview Mode sample user)
  assert.deepEqual(
    sortStoreThemes(['midnight', 'ocean']).map((t) => t.id),
    ['neon', 'sunset', 'midnight', 'ocean']
  );

  // Player owns Sunset: Neon & Ocean stay first in original order, Midnight & Sunset move to end
  assert.deepEqual(
    sortStoreThemes(['midnight', 'sunset']).map((t) => t.id),
    ['neon', 'ocean', 'midnight', 'sunset']
  );

  // All-owned case: every theme stays returned in the list
  const allIds = BOARD_THEMES.map((t) => t.id);
  const allSorted = sortStoreThemes(allIds);
  assert.equal(allSorted.length, BOARD_THEMES.length);
  assert.deepEqual(
    allSorted.map((t) => t.id),
    ['midnight', 'neon', 'sunset', 'ocean']
  );
  assert.ok(allSorted.every((t) => isThemeOwned(t.id, allIds)));
});

test('getOwnedThemeCatalog shows only owned themes (always Midnight) with active theme first', () => {
  // Fresh player sees only Midnight
  assert.deepEqual(
    getOwnedThemeCatalog(['midnight'], 'midnight').map((t) => t.id),
    ['midnight']
  );
  assert.deepEqual(
    getOwnedThemeCatalog([], 'midnight').map((t) => t.id),
    ['midnight']
  );

  // Player owns Midnight + Ocean, Midnight active
  assert.deepEqual(
    getOwnedThemeCatalog(['midnight', 'ocean'], 'midnight').map((t) => t.id),
    ['midnight', 'ocean']
  );

  // Switching active theme to Ocean moves Ocean to first position; Midnight remains available
  assert.deepEqual(
    getOwnedThemeCatalog(['midnight', 'ocean'], 'ocean').map((t) => t.id),
    ['ocean', 'midnight']
  );

  // Unowned/locked theme never appears even if activeTheme points to it; falls back to Midnight first
  assert.deepEqual(
    getOwnedThemeCatalog(['midnight', 'sunset'], 'neon').map((t) => t.id),
    ['midnight', 'sunset']
  );

  // Even if Midnight were missing from ownedThemes, it remains available in Settings
  assert.deepEqual(
    getOwnedThemeCatalog(['sunset'], 'sunset').map((t) => t.id),
    ['sunset', 'midnight']
  );

  assert.equal(DEFAULT_THEME_ID, 'midnight');
});

test('Preview Mode sample user works seamlessly with Store and Settings theme ordering', () => {
  const preview = buildPreviewBootstrapState('2026-12-23');
  assert.deepEqual(preview.profile.ownedThemes, ['midnight', 'ocean']);
  assert.equal(preview.profile.activeTheme, 'midnight');

  assert.deepEqual(
    sortStoreThemes(preview.profile.ownedThemes).map((t) => t.id),
    ['neon', 'sunset', 'midnight', 'ocean']
  );
  assert.deepEqual(
    getOwnedThemeCatalog(preview.profile.ownedThemes, preview.profile.activeTheme).map((t) => t.id),
    ['midnight', 'ocean']
  );
});

test('StoreScreen keeps Board Themes visible, renders owned themes as inert faded Owned cards, and removes Equip from Store', () => {
  const storeSource = readProjectFile('src/components/StoreScreen.tsx');
  const themesStart = storeSource.indexOf('id="themes-heading"');
  const themesEnd = storeSource.indexOf('ref={coinPacksRef}');
  assert.ok(themesStart !== -1 && themesEnd > themesStart);
  const themesSection = storeSource.slice(themesStart, themesEnd);

  // Uses shared sorting and ownership helpers; section is never conditionally hidden
  assert.match(themesSection, /sortStoreThemes\(profile\.ownedThemes\)/);
  assert.match(themesSection, /isThemeOwned\(theme\.id, profile\.ownedThemes\)/);
  assert.match(themesSection, /data-testid="store-themes-list"/);

  // Owned cards are non-interactive faded <div> with plain Owned label and no Active/Use/Equip
  assert.match(themesSection, /if \(isOwned\)[\s\S]*<div[\s\S]*aria-disabled="true"[\s\S]*opacity-60[\s\S]*Owned/);
  assert.doesNotMatch(themesSection, />Use</);
  assert.doesNotMatch(themesSection, />Active</);
  assert.doesNotMatch(themesSection, /onEquipTheme\(/);

  // Unbought purchase modal shows Done only (canEquip: false) with no onEquip callback
  assert.match(themesSection, /canEquip:\s*false/);
  assert.doesNotMatch(themesSection, /onEquip:/);
  assert.doesNotMatch(themesSection, /canEquip:\s*true/);
});

test('SettingsScreen shows only owned themes via getOwnedThemeCatalog with Active first and closes on switch', () => {
  const settingsSource = readProjectFile('src/components/SettingsScreen.tsx');
  const pickerStart = settingsSource.indexOf('data-testid="theme-picker-modal"');
  const pickerEnd = settingsSource.indexOf('      </div>\n    </div>', pickerStart);
  assert.ok(pickerStart !== -1 && pickerEnd > pickerStart);
  const pickerSection = settingsSource.slice(pickerStart, pickerEnd);

  const gridStart = settingsSource.indexOf('data-testid="settings-themes-grid"');
  const gridEnd = settingsSource.indexOf('data-testid="theme-picker-open-store"', gridStart);
  assert.ok(gridStart !== -1 && gridEnd > gridStart);
  const gridSection = settingsSource.slice(gridStart, gridEnd);

  assert.match(gridSection, /getOwnedThemeCatalog\(profile\.ownedThemes, profile\.activeTheme\)/);
  assert.match(gridSection, /data-active=\{isActive \? 'true' : 'false'\}/);
  assert.match(gridSection, /isActive \? 'Active' : 'Owned'/);
  assert.match(gridSection, /onEquipTheme\(theme\.id\)/);
  assert.match(pickerSection, /setShowThemePicker\(false\)/);

  // No unowned/locked themes or Store redirect inside the Settings themes grid
  assert.doesNotMatch(gridSection, /in Store/);
  assert.doesNotMatch(gridSection, /<Lock/);
  assert.doesNotMatch(gridSection, /onNavigateStore/);
});
