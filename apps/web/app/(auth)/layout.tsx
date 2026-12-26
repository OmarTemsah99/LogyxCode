import Squares from '@/components/Squares';
import { ModeToggle } from '@/components/ui/ModeToggle';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Squares speed={0.2} direction="diagonal" />
      <div className="fixed top-4 right-4 z-50">
        <ModeToggle />
      </div>
      {children}
    </>
  );
}
