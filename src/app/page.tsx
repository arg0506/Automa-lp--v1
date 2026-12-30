import Nav from "@/components/layout/Nav";
import LoadingScreen from "@/components/ui/LoadingScreen";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import Hero from "@/components/sections/Hero";
import Vision from "@/components/sections/Vision";
import HowItWorks from "@/components/sections/HowItWorks";
import UseCases from "@/components/sections/UseCases";
import BuiltOnNear from "@/components/sections/BuiltOnNear";
import FinalCTA from "@/components/sections/FinalCTA";
import Footer from "@/components/layout/Footer";

export default function Page() {
  return (
    <>
      <LoadingScreen />
      <ScrollProgressBar />
      <Nav />
      <main id="main">
        <Hero />
        <Vision />
        <HowItWorks />
        <UseCases />
        <BuiltOnNear />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}
