import NavBar from '@/components/NavBar/NavBar';
import Squares from '@/components/Squares';
import Footer from '@/components/home/Footer';

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Squares speed={0.2} direction="diagonal" />
      <NavBar />
      {children}
      <Footer />
    </>
  );
}
