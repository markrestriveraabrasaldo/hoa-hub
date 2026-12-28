import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { DeskPage, Sheet } from '../../components/desk.tsx';
import { Warning } from '../../components/slip.tsx';
import { TextField } from '../../components/text-field.tsx';
import { fieldError, generalError, textOf } from '../../lib/form.ts';
import styles from './auth.module.css';
import { createHoa } from './hoa-api.ts';

export function CreateHoaPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: createHoa,
    onSuccess: async ({ id }) => {
      // Its page shows whether the invite went out.
      await navigate(`/hoas/${String(id)}`, { replace: true });
      await queryClient.invalidateQueries({ queryKey: ['hoas'] });
    },
  });
  const warning = generalError(create.error, ['name', 'adminEmail']);

  return (
    <DeskPage title="Create an HOA" summary="Then invite its first HOA Admin">
      <form
        className={`${styles.form} ${styles.deskForm}`}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          create.mutate({ name: textOf(form, 'name'), adminEmail: textOf(form, 'adminEmail') });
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
