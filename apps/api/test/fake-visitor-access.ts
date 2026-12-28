import { MapVisitorAccess, type VisitorPass } from '../src/map/map-visitor-access.js';

/** Stands in for gate passes: a test says which token opens what. */
export class FakeVisitorAccess extends MapVisitorAccess {
  readonly passes = new Map<string, VisitorPass>();

  override check(token: string): Promise<VisitorPass | null> {
    return Promise.resolve(this.passes.get(token) ?? null);
  }
}
