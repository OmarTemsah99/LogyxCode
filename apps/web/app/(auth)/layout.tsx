import Squares from '@/components/Squares';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Squares speed={0.2} direction="diagonal" />
      {children}
    </>
  );
}
