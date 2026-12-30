/** A mobile number in groups, such as `0917 555 0100`, which is easier to read and to dial. Any other stays as it is. */
export function phoneText(phone: string): string {
  const parts = /^(?<start>\+63|0)(?<net>9\d{2})(?<middle>\d{3})(?<end>\d{4})$/.exec(phone)?.groups;
  if (parts === undefined) {
    return phone;
  }
  const { start, net, middle, end } = parts;
  return `${start === '0' ? `0${net ?? ''}` : `+63 ${net ?? ''}`} ${middle ?? ''} ${end ?? ''}`;
}
