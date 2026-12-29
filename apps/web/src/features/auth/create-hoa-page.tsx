import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { useSayDone } from '../../components/done-slip.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Note, Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import { type Area, AREAS_KEY, areaLabel, searchFreeAreas } from './area-api.ts';
import styles from './auth.module.css';
import { createHoa } from './hoa-api.ts';
import { isSearching, SearchPicker } from '../../components/search-picker.tsx';

export function CreateHoaPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const sayDone = useSayDone();
  const [area, setArea] = useState<Area | null>(null);
  const create = useMutation({
    mutationFn: createHoa,
    onSuccess: async ({ id, emailSent }, { name, adminEmail }) => {
      if (emailSent) {
        sayDone(`${name.trim()} is created. We sent an invite to ${adminEmail.trim()}.`);
      }
      // Its page shows whether the invite went out.
      await navigate(`/hoas/${String(id)}`, { replace: true });
      await queryClient.invalidateQueries({ queryKey: ['hoas'] });
      await queryClient.invalidateQueries({ queryKey: AREAS_KEY });
    },
  });
  const areaProblem = fieldError(create.error, 'areaId');
  const warning = generalError(create.error, ['name', 'adminEmail', 'areaId']);

  return (
    <DeskPage title="Create an HOA" summary="Then invite its first HOA Admin">
      <form
        className={`${styles.form} ${styles.deskForm}`}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (isSearching()) {
            return;
          }
          const form = new FormData(event.currentTarget);
          create.mutate({
            name: textOf(form, 'name'),
            adminEmail: textOf(form, 'adminEmail'),
            areaId: area?.id,
          });
        }}
      >
        <Sheet title="HOA">
          <TextField
            label="HOA name"
            name="name"
            type="text"
            autoComplete="off"
            placeholder="e.g. Greenfield Village"
            hint="The HOA gets its own join link for residents."
            error={fieldError(create.error, 'name')}
          />
        </Sheet>
        <Sheet title="Area it owns">
          <SearchPicker
            searchLabel="Find a village or phase"
            placeholder="Village, phase or estate"
            hint="Only areas that belong to no HOA are listed. You can link more later."
            legend="Village or phase"
            name="areaId"
            nouns={['village or phase', 'villages and phases']}
            queryKey={[...AREAS_KEY, 'free']}
            find={searchFreeAreas}
            labelOf={areaLabel}
            picked={area}
            onPick={setArea}
            error={areaProblem}
            whenNone={
              <Note>
                An HOA needs a village or a phase to look after, and none is free yet. Create a
                village first, then come back here.
              </Note>
            }
          />
          <Link to="/estates" className={styles.link}>
            Set up estates, villages and phases
          </Link>
        </Sheet>
        <Sheet title="First HOA Admin">
          <TextField
            label="Email"
            name="adminEmail"
            type="email"
            autoComplete="off"
            placeholder="admin@example.com"
            hint="We email them an invite. The link lasts 7 days."
            error={fieldError(create.error, 'adminEmail')}
          />
        </Sheet>
        {warning === null ? null : <Warning>{warning}</Warning>}
        <Button busy={create.isPending}>Create HOA and send invite</Button>
        <Link to="/hoas" className={`${styles.link} ${styles.linkCentered}`}>
          Cancel
        </Link>
      </form>
    </DeskPage>
  );
}
