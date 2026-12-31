import { describe, expect, it } from 'vitest';
import { MODEL_LAYOUTS } from './faceplateModels';
import { frontPanelFor, panelScale } from './frontPanels';

/** The keys placeOnPanel gives a layout's sockets. */
const layoutKeys = (model: string) => (MODEL_LAYOUTS[model].panel ?? []).flatMap((b) => b.rows.flat()).flatMap((s) => {
  if ('space' in s) return [];
  if ('console' in s) return ['console'];
  if ('cage' in s) return [s.cage];
  return [s.combo ? `${s.port}-${s.combo.side}` : s.port];
});
const models = Object.keys(MODEL_LAYOUTS).filter((m) => MODEL_LAYOUTS[m].panel);

describe('front panels to scale', () => {
  it.each(models)('%s has a place for every socket, and no other', (model) => {
    const shape = frontPanelFor(model)!;
    expect(shape.sockets.map((s) => s.key).sort()).toEqual(layoutKeys(model).sort());
  });
  it.each(models)('%s keeps its sockets on the panel and apart', (model) => {
    const { sockets, width, height } = frontPanelFor(model)!;
    for (const s of sockets) {
      expect(s.x > 0 && s.y > 0 && s.x + s.w < width && s.y + s.h < height, s.key).toBe(true);
      const over = sockets.filter((o) => o !== s && o.x < s.x + s.w && s.x < o.x + o.w && o.y < s.y + s.h && s.y < o.y + o.h);
      expect(over.map((o) => o.key), s.key).toEqual([]);
    }
  });
  it('finds a model with its case ending, and none it has no drawing of', () => {
    expect(frontPanelFor('CRS328-4C-20S-4S+RM')).toBe(frontPanelFor('crs328-4c-20s-4s+'));
    expect(frontPanelFor('CRS310-1G-5S-4S+IN')).toBeDefined();
    expect(frontPanelFor('CRS328-24P-4S+')).toBeUndefined();
    expect(frontPanelFor(null)).toBeUndefined();
  });
  it('fits the page without making ports too small or too big', () => {
    expect(panelScale(1000, 443)).toBeCloseTo(2.257, 2);
    expect(panelScale(320, 443)).toBe(1.7);
    expect(panelScale(1600, 200)).toBe(3.4);
  });
});

describe('speed lights', () => {
  const speedLed = (model: string, key: string) => frontPanelFor(model)!.sockets.find((s) => s.key === key)!.leds!.map((l) => l.speed);
  it('has a second light for the full speed of the cage, where the unit has one', () => {
    expect(speedLed('CRS310-1G-5S-4S+', 'sfp1')).toEqual([undefined, '1G']);
    expect(speedLed('CRS310-1G-5S-4S+', 'sfp-sfpplus1')).toEqual([undefined, '10G']);
    expect(speedLed('CRS317-1G-16S+', 'sfp-sfpplus9')).toEqual([undefined, '10G']);
    expect(speedLed('CRS328-4C-20S-4S+', 'sfp1')).toEqual([undefined, '1G']);
    expect(speedLed('CRS328-4C-20S-4S+', 'sfp-sfpplus4')).toEqual([undefined, '10G']);
  });
});
