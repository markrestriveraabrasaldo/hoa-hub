import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Button } from '../../components/button.tsx';
import { Warning } from '../../components/slip.tsx';
import { ApiError } from '../../lib/api-client.ts';
import { generalError } from '../../lib/form.ts';
import { setPageHoa } from '../../lib/page-hoa.ts';
import { endAddress } from '../../lib/this-device.ts';
import { signOut } from './auth-api.ts';

export function SignOutButton() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const leave = useMutation({
    mutationFn: async () => {
      // First, while the person is still signed in, and whatever the server says to it:
      // a device that is signed out shows nothing any more.
      const deviceAddress = await endAddress();
      try {
        await signOut(deviceAddress);
      } catch (error) {
        // The session had already ended, which is what was asked for.
        if (!(error instanceof ApiError && error.code === 'not_signed_in')) {
          throw error;
        }
      }
    },
    onSuccess: async () => {
      await navigate('/sign-in', { replace: true });
      // Nothing about the person stays behind for the next one on this device.
      queryClient.clear();
      setPageHoa(null);
    },
  });
  const warning = generalError(leave.error, []);

  return (
    <>
      {warning === null ? null : <Warning>{warning}</Warning>}
      <Button
        kind="destructive"
        busy={leave.isPending}
        onPress={() => {
          leave.mutate();
        }}
      >
        Sign out
      </Button>
    </>
  );
}
