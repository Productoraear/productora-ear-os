import { permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function LegacyOtzarretaPage(): never {
  permanentRedirect('/ezkertza-berria');
}
