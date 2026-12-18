import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_ONE_BIRDS,
  COMPENDIUM_BOOKS,
  getSliderDirectionState,
  isBookAccessible,
  stepBookSlider,
} from './compendiumData';

test('COMPENDIUM_BOOKS lists 6 books across 3 two-part volumes (I, I, II, II, III, III)', () => {
  assert.equal(COMPENDIUM_BOOKS.length, 6);
  const expectedRomans = ['I', 'I', 'II', 'II', 'III', 'III'];
  const expectedSubtitles = [
    'Volume I',
    'Volume I',
    'Volume II',
    'Volume II',
    'Volume III',
    'Volume III',
  ];

  for (let i = 0; i < 6; i++) {
    assert.equal(COMPENDIUM_BOOKS[i].number, i + 1);
    assert.equal(COMPENDIUM_BOOKS[i].roman, expectedRomans[i]);
    assert.equal(COMPENDIUM_BOOKS[i].subtitle, expectedSubtitles[i]);
  }

  assert.equal(COMPENDIUM_BOOKS[2].title, 'The Book of the More Corpulent Flying Birds, Part I');
  assert.equal(COMPENDIUM_BOOKS[3].title, 'The Book of the More Corpulent Flying Birds, Part II');
  assert.equal(
    COMPENDIUM_BOOKS[4].title,
    'The Book of the Birds of the Rapine & Carrion, Part I'
  );
  assert.equal(
    COMPENDIUM_BOOKS[5].title,
    'The Book of the Birds of the Rapine & Carrion, Part II'
  );

  assert.equal(isBookAccessible(1), true);
  assert.ok(COMPENDIUM_BOOKS[0].coverImage?.endsWith('.webp'));
  for (let n = 2; n <= 6; n++) {
    assert.equal(isBookAccessible(n), false, `Book ${n} must be unavailable/grey`);
    assert.equal(COMPENDIUM_BOOKS[n - 1].coverImage, null);
  }
});

test('getSliderDirectionState exposes edge arrows matching neighboring books', () => {
  const first = getSliderDirectionState(1, 6);
  assert.equal(first.hasLeft, false);
  assert.equal(first.hasRight, true);
  assert.equal(first.nextBookNumber, 2);
  assert.equal(first.pulseDirection, 'right');

  const middle = getSliderDirectionState(3, 6);
  assert.equal(middle.hasLeft, true);
  assert.equal(middle.hasRight, true);
  assert.equal(middle.prevBookNumber, 2);
  assert.equal(middle.nextBookNumber, 4);
  assert.equal(middle.pulseDirection, 'both');

  const last = getSliderDirectionState(6, 6);
  assert.equal(last.hasLeft, true);
  assert.equal(last.hasRight, false);
  assert.equal(last.prevBookNumber, 5);
  assert.equal(last.pulseDirection, 'left');
});

test('stepBookSlider clamps strictly between 1 and 6', () => {
  assert.equal(stepBookSlider(1, -1), 1);
  assert.equal(stepBookSlider(1, 1), 2);
  assert.equal(stepBookSlider(6, 1), 6);
  assert.equal(stepBookSlider(6, -1), 5);
});

test('BOOK_ONE_BIRDS defines all 11 Nigerian bird species in Volume I Part I', () => {
  assert.equal(BOOK_ONE_BIRDS.length, 11);
  const expectedNames = [
    'The Laughing Dove',
    'The Rock Firefinch',
    'The Jos Plateau Indigobird',
    'The African Thrush',
    'The Anambra Waxbill',
    'The Ibadan Malimbe',
    'The Yellow-fronted Canary',
    'The African Pied Wagtail',
    'The Red-Cheeked Cordonbleu',
    'The Bronze Mannikin',
    'The Common Bulbul',
  ];

  BOOK_ONE_BIRDS.forEach((bird, idx) => {
    assert.equal(bird.commonName, expectedNames[idx]);
    assert.ok(bird.scientificName.length > 0);
    assert.ok(bird.fieldNote.length > 0);
    assert.ok(bird.imageUrl.startsWith('/assets/books/'));
    assert.ok(bird.imageUrl.endsWith('.webp'));
  });
});
