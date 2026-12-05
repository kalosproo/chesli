import { ReviewScreen } from '../../../components/review-screen';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ReviewScreen id={(await params).id} />;
}
