'use client';

import { usePathname } from 'next/navigation';
import TutorFab from '@/components/TutorFab';
import { useSession } from '@/lib/useSession';

export default function GlobalTutor() {
  const session = useSession();
  const path = usePathname() || '/';
  if (!session || /^\/(admin|payment)/.test(path)) return null;
  const courseId = path.match(/^\/course\/([^/]+)/)?.[1];
  return <TutorFab courseId={courseId} token={session.access_token} />;
}
