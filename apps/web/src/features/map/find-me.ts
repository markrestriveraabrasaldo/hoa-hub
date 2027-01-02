import { GeolocateControl, type Map as MapLibreMap } from 'maplibre-gl';

/** What lies over the map at each side, in pixels. */
export interface Covered {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Whether the map shows where the person is, or why it does not. */
export type FindingMe = 'off' | 'looking' | 'on' | 'missing' | 'away';

/** What a browser says when the person or the device does not allow it. */
const NOT_ALLOWED = 1;

/**
 * Where the person who looks is, as a dot on the map that follows them. The browser asks them first,
 * and the position stays in the browser. The map library's own button for it is out of sight.
 */
export class FindMe {
  private readonly control: GeolocateControl;
  private readonly onChange: (finding: FindingMe) => void;
  /** The control reads it again each time it moves the map. */
  private readonly camera: { maxZoom: number; padding: Covered } = {
    maxZoom: 18,
    padding: { top: 0, bottom: 0, left: 0, right: 0 },
  };
  private finding: FindingMe = 'off';

  constructor(map: MapLibreMap, onChange: (finding: FindingMe) => void) {
    this.onChange = onChange;
    this.control = new GeolocateControl({
      positionOptions: { enableHighAccuracy: true, timeout: 15_000 },
      trackUserLocation: true,
      fitBoundsOptions: this.camera,
    });
    this.control.on('trackuserlocationstart', () => {
      if (this.finding !== 'on') {
        this.say('looking');
      }
    });
    this.control.on('trackuserlocationend', () => {
      this.say('off');
    });
    // It "ends" when someone moves the map too. Only the map stops following then, and the dot stays.
    this.control.on('userlocationlostfocus', () => {
      this.say('on');
    });
    this.control.on('geolocate', () => {
      this.say('on');
    });
    this.control.on('outofmaxbounds', () => {
      this.giveUp('away');
    });
    this.control.on('error', ({ code }) => {
      if (code === NOT_ALLOWED) {
        this.say('missing');
      } else if (this.finding !== 'on') {
        // Once it was found, a moment without a signal leaves the dot where it was.
        this.giveUp('missing');
      }
    });
    map.addControl(this.control, 'top-right');
  }

  keepClearOf(covered: Covered): void {
    this.camera.padding = covered;
  }

  /** Starts, goes back to the dot after the map was moved, or stops. */
  press(): void {
    if (!this.control.trigger()) {
      this.say('missing');
    }
  }

  private giveUp(why: 'missing' | 'away'): void {
    // The control goes on trying after a failure, until it is pressed once more.
    this.control.trigger();
    this.say(why);
  }

  private say(finding: FindingMe): void {
    this.finding = finding;
    this.onChange(finding);
  }
}
