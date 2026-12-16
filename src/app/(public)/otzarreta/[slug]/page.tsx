import { permanentRedirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default function LegacyOtzarretaSlugPage(): never {
  permanentRedirect('/ezkertza-berria');
}
