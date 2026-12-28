import { skipToken, useQuery } from '@tanstack/react-query';
import { pictureLink } from './map-editor-api.ts';

interface PictureLink {
  /** Nothing while it is asked for, or when there is no picture. */
  readonly url: string | undefined;
  readonly isMissing: boolean;
  readonly askAgain: () => void;
}

/** An address for a stored picture. It works for a minute, so it is asked for anew each time a picture opens. */
export function usePictureLink(hoaId: number, fileKey: string | null): PictureLink {
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['map', 'picture', hoaId, fileKey],
    queryFn: fileKey === null ? skipToken : ({ signal }) => pictureLink(hoaId, fileKey, signal),
    // The picture stays once it is loaded, so a new address is only needed to load it again.
    staleTime: Infinity,
    refetchOnMount: 'always',
    gcTime: 0,
  });
  return {
    url: isFetching ? undefined : data,
    isMissing: isError,
    askAgain: () => void refetch(),
  };
}
