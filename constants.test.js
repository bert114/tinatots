import { describe, expect, it } from 'vitest';
import {
    MEME_CHALLENGE_DECK_SCOPES,
    MEME_CHALLENGE_FRAME_THEMES,
    MEME_CHALLENGE_LAYOUTS,
    MEME_CHALLENGE_PLAYERS,
    MEME_CHALLENGE_SHOT_COUNTS,
    MEME_CHALLENGE_STRIP_MODES,
} from './constants.js';

describe('Meme Challenge shared constants', () => {
    it('exports expected player modes, shot counts, strip modes, layouts, frame themes, and deck scopes', () => {
        expect(MEME_CHALLENGE_PLAYERS).toEqual(['solo', 'duo']);
        expect(MEME_CHALLENGE_SHOT_COUNTS).toEqual([1, 3, 4]);
        expect(MEME_CHALLENGE_STRIP_MODES).toEqual(['roulette', 'same_meme']);
        expect(MEME_CHALLENGE_LAYOUTS).toEqual(['side_by_side', 'vertical_strip', 'grid_2x2']);
        expect(MEME_CHALLENGE_FRAME_THEMES).toEqual([
            'blush_stationery',
            'classic_cream',
            'midnight_film',
        ]);
        expect(MEME_CHALLENGE_DECK_SCOPES).toEqual([
            'builtin',
            'uploads',
            'library',
            'custom',
            'album',
        ]);
    });
});
