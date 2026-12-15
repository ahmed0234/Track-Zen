import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/mode-toggle";

const page = () => {
  return (
    <div>
      <header className="flex items-center justify-between border-b px-6 py-3">
        <h1>TrackZen</h1>
        <ModeToggle />
      </header>
      <Button>Hello, TrackZen!</Button>
    </div>
  );
};

export default page;
