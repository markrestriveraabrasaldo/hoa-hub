import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ButtonLink } from '../../components/button.tsx';
import { DeskPage } from '../../components/desk.tsx';
import { DrawerHint, WithDrawer } from '../../components/drawer.tsx';
import { Folder } from '../../components/folder.tsx';
import { Loaded } from '../../components/loaded.tsx';
import { Pager, RowButton } from '../../components/rows.tsx';
import { PAGE_SIZE } from '../../lib/paging.ts';
import styles from './auth.module.css';
import { fetchHoas, type HoaInList } from './hoa-api.ts';
import folderStyles from './hoas.module.css';
import { OpenHoa } from './open-hoa.tsx';
import { adminsOf } from './person-text.ts';

/** Every HOA as a folder. The one in the address is open. */
export function HoasPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  // Its folder, to go back to.
  const opener = useRef<HTMLButtonElement>(null);
  const hoas = useQuery({
    queryKey: ['hoas', 'list', page],
    queryFn: ({ signal }) => fetchHoas(page, signal),
    placeholderData: keepPreviousData,
  });
  const close = useCallback(() => {
    void navigate('/hoas');
    opener.current?.focus();
  }, [navigate]);

  return (
    <DeskPage
      title="HOAs"
      summary="Every HOA in the app"
      action={
        <Link to="/hoas/new" className={styles.buttonLink}>
          Create HOA
        </Link>
      }
    >
      <WithDrawer
        beside={
          id === undefined ? (
            hoas.data?.total === 0 ? null : (
              <DrawerHint>
                Press an HOA to invite its admin, look in with the support view, or edit its map.
              </DrawerHint>
            )
          ) : (
            <OpenHoa key={id} id={id} onClose={close} />
          )
        }
      >
        <Loaded query={hoas}>
          {({ items, total }) => (
            <>
              {total === 0 ? (
                <>
                  <p className={styles.intro}>
                    There are no HOAs yet. An HOA looks after a village or a phase, so set that up
                    first. Then create the HOA.
                  </p>
                  <ButtonLink kind="secondary" to="/estates">
                    Set up estates, villages and phases
                  </ButtonLink>
                </>
              ) : null}
              <ul aria-label="HOAs" className={folderStyles.folders}>
                {items.map((hoa) => (
                  <HoaFolder
                    key={hoa.id}
                    hoa={hoa}
                    isOpen={String(hoa.id) === id}
                    onPress={(button) => {
                      opener.current = button;
                      void navigate(`/hoas/${String(hoa.id)}`);
                    }}
                  />
                ))}
              </ul>
              <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
            </>
          )}
        </Loaded>
      </WithDrawer>
    </DeskPage>
  );
}

function HoaFolder({
  hoa: { name, adminCount, estates },
  isOpen,
  onPress,
}: {
  readonly hoa: HoaInList;
  readonly isOpen: boolean;
  readonly onPress: (button: HTMLButtonElement) => void;
}) {
  return (
    <li className={isOpen ? `${folderStyles.folder} ${folderStyles.open}` : folderStyles.folder}>
      <Folder title={estates.length === 0 ? 'No estate' : estates.join(', ')} isLoose={!isOpen}>
        <div className={folderStyles.inside}>
          <div className={folderStyles.text}>
            <p className={folderStyles.name}>{name}</p>
            <p className={adminCount === 0 ? folderStyles.needs : styles.helper}>
              {adminsOf(adminCount)}
            </p>
          </div>
          <RowButton label={`Open ${name}`} isOpen={isOpen} onPress={onPress} />
        </div>
      </Folder>
    </li>
  );
}
