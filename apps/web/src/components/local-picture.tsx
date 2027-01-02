import { type CSSProperties, useCallback } from 'react';

interface LocalPictureProps {
  readonly file: File;
  readonly alt: string;
  readonly className?: string | undefined;
  readonly style?: CSSProperties | undefined;
  readonly onLoad?: (picture: HTMLImageElement) => void;
  /** This browser can't open it. */
  readonly onError?: () => void;
}

/** A picture that is only on this device. It has an address for as long as it is shown. */
export function LocalPicture({ file, alt, className, style, onLoad, onError }: LocalPictureProps) {
  const open = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => {
        URL.revokeObjectURL(url);
      };
    },
    [file],
  );
  return (
    <img
      ref={open}
      alt={alt}
      draggable={false}
      className={className}
      style={style}
      onLoad={({ currentTarget }) => {
        onLoad?.(currentTarget);
      }}
      onError={onError}
    />
  );
}
