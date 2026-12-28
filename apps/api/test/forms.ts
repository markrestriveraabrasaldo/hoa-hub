/** The fields of a form. `undefined` leaves one out. */
export type FormFields = Readonly<Record<string, string | undefined>>;

/** A form as a browser sends it, with a file or without. The field of the file is `receipt` unless told otherwise. */
export function formOf(
  fields: FormFields,
  file?: { content: Uint8Array; name?: string; field?: string },
): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) {
      form.set(name, value);
    }
  }
  if (file !== undefined) {
    form.set(
      file.field ?? 'receipt',
      new Blob([new Uint8Array(file.content)]),
      file.name ?? 'picture.png',
    );
  }
  return form;
}
