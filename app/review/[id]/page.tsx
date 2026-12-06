import { ReviewScreen } from '../../../components/review-screen';

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ply?: string | string[] }>;
}) {
  const [{ id }, { ply }] = await Promise.all([params, searchParams]);
  const requested = typeof ply === 'string' && /^\d+$/.test(ply) ? Number(ply) : undefined;
  const initialPly = Number.isSafeInteger(requested) ? requested : undefined;
  return <ReviewScreen key={id + ':' + (initialPly ?? '')} id={id} initialPly={initialPly} />;
}
