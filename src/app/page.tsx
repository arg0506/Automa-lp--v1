import type { Metadata } from "next";
import Nav from "@/components/layout/Nav";
import LoadingScreen from "@/components/ui/LoadingScreen";
import { ScrollProgressBar } from "@/components/ui/MotionPrimitives";
import { HomeStructuredData } from "@/components/seo/StructuredData";
import Hero from "@/components/sections/Hero";
import ChainMarquee from "@/components/sections/ChainMarquee";
import Vision from "@/components/sections/Vision";
import HowItWorks from "@/components/sections/HowItWorks";
import UseCases from "@/components/sections/UseCases";
import BuiltOnNear from "@/components/sections/BuiltOnNear";
import FinalCTA from "@/components/sections/FinalCTA";
import Footer from "@/components/layout/Footer";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function Page() {
  return (
    <>
      <HomeStructuredData />
      <LoadingScreen />
      <ScrollProgressBar />
      <Nav />
      <main id="main">
        <Hero />
        <ChainMarquee />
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
