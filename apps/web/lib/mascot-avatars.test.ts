import {
  type AvatarMoodPreset,
  MASCOT_AVATARS,
  findMascotPresetByUri,
  getMascotAvatarById,
  getMascotAvatarByMood,
  getMascotAvatarBySeed,
  getRandomMascotAvatar,
  isMascotAvatarUri,
  resolveUserAvatar,
} from './mascot-avatars';

describe('mascot-avatars', () => {
  it('defines 15 unique curated Logy neural-brain mascot personas including all 12 mood presets with .webp URLs and SVG source', () => {
    expect(MASCOT_AVATARS).toHaveLength(15);
    const ids = new Set(MASCOT_AVATARS.map((a) => a.id));
    const uris = new Set(MASCOT_AVATARS.map((a) => a.dataUri));
    expect(ids.size).toBe(15);
    expect(uris.size).toBe(15);

    for (const preset of MASCOT_AVATARS) {
      expect(preset.webpUrl).toMatch(/^\/avatars\/logy-.*\.webp$/);
      expect(preset.dataUri).toBe(preset.webpUrl);
      expect(preset.svg).toContain('<svg');
      expect(findMascotPresetByUri(preset.dataUri)?.id).toBe(preset.id);
      expect(isMascotAvatarUri(preset.dataUri)).toBe(true);
    }

    const allMoodPresets: AvatarMoodPreset[] = [
      'idle',
      'thinking',
      'disconnected',
      'happy',
      'password-hidden',
      'password-peek',
      'sleeping',
      'guarded',
      'error',
      'loading',
      'dizzy',
      'overclock',
    ];

    for (const mood of allMoodPresets) {
      const moodAvatar = getMascotAvatarByMood(mood);
      expect(moodAvatar).toBeDefined();
      expect(moodAvatar?.mood).toBe(mood);
    }
  });

  it('deterministically maps user seeds to the same mascot persona', () => {
    const first = getMascotAvatarBySeed('omar@logyxcode.dev');
    const second = getMascotAvatarBySeed('OMAR@logyxcode.dev ');
    expect(first.id).toBe(second.id);
    expect(first.dataUri).toBe(second.dataUri);
  });

  it('looks up presets by id and returns random presets excluding current id/URI', () => {
    const classic = getMascotAvatarById('logy-classic');
    expect(classic?.name).toBe('Code Architect');

    const guarded = getMascotAvatarByMood('guarded');
    expect(guarded?.id).toBe('logy-amber-hex');
    expect(guarded?.svg).toContain('<polygon');

    const disconnected = getMascotAvatarByMood('disconnected');
    expect(disconnected?.id).toBe('logy-disconnected');

    const thinking = getMascotAvatarByMood('thinking');
    expect(thinking?.id).toBe('logy-thinking');

    const randomOther = getRandomMascotAvatar(classic?.id);
    expect(randomOther.id).not.toBe(classic?.id);
  });

  it('resolves custom avatars when provided and replaces empty or legacy shadcn placeholders with seeded mascot avatars', () => {
    const customUrl = 'https://cdn.logyxcode.dev/avatars/custom-123.webp';
    expect(resolveUserAvatar(customUrl, 'user-1')).toBe(customUrl);

    const expectedFallback = getMascotAvatarBySeed('user-1').dataUri;
    expect(resolveUserAvatar(null, 'user-1')).toBe(expectedFallback);
    expect(resolveUserAvatar('', 'user-1')).toBe(expectedFallback);
    expect(resolveUserAvatar('https://github.com/shadcn.png', 'user-1')).toBe(
      expectedFallback,
    );
  });
});
