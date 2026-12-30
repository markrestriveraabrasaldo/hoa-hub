import type { AdminLot } from './hoa-api.ts';
import styles from './lot-plan.module.css';
import { labelOf } from './places.ts';

interface LotPlanProps {
  readonly label: string;
  readonly lots: readonly AdminLot[];
  readonly pickedId: number | null;
  readonly onPick: (lot: AdminLot, button: HTMLButtonElement) => void;
}

/** Lots drawn side by side, as on a site plan. Pressing one opens it. */
export function LotPlan({ label, lots, pickedId, onPick }: LotPlanProps) {
  return (
    <ul aria-label={label} className={styles.plan}>
      {lots.map((lot) => {
        const { block, number, name } = labelOf(lot.name, lot.area);
        const isPicked = lot.id === pickedId;
        return (
          <li key={lot.id} className={number === null ? styles.named : undefined}>
            <button
              type="button"
              aria-label={`Open ${lot.name}`}
              aria-expanded={isPicked}
              className={isPicked ? `${styles.lot} ${styles.picked}` : styles.lot}
              onClick={({ currentTarget }) => {
                onPick(lot, currentTarget);
              }}
            >
              <span className={styles.small}>{block ?? 'Lot'}</span>
              <span className={number === null ? styles.name : styles.number}>
                {number ?? name}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The lot that is open, as the plate on its gatepost. */
export function LotPlate({
  lot,
  place,
}: {
  readonly lot: { readonly name: string; readonly area?: AdminLot['area'] };
  /** Where it is, above its name. */
  readonly place: string | null;
}) {
  const { number, name } = labelOf(lot.name, lot.area ?? null);
  return (
    <div className={styles.plate}>
      {number === null ? null : (
        <span aria-hidden="true" className={styles.plateNumber}>
          {number}
        </span>
      )}
      <div className={styles.plateText}>
        {place === null ? null : <p className={styles.small}>{place}</p>}
        <h2 className={styles.plateName}>{name}</h2>
      </div>
    </div>
  );
}
