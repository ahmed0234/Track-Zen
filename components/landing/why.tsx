import { Check, EyeOff, Fingerprint, ShieldCheck } from "lucide-react";

import { SectionTitle } from "./chapter";

const ROWS = [
  {
    topic: "Setting up",
    typical: "Tags, events and goals to configure",
    trackzen: "One line of code. Buttons and forms are found for you",
  },
  {
    topic: "Finding an answer",
    typical: "Dozens of reports to dig through",
    trackzen: "One page each for traffic, sources and conversions",
  },
  {
    topic: "Counting form sends",
    typical: "Custom events or goals to set up",
    trackzen: "Automatic, and only when the form is sent successfully",
  },
  {
    topic: "Your visitors' privacy",
    typical: "Usually rely on cookies",
    trackzen: "No cookies and no stored IP addresses",
  },
];

const PRIVACY = [
  {
    icon: ShieldCheck,
    title: "No cookies",
    text: "Nothing is stored on your visitors' devices.",
  },
  {
    icon: Fingerprint,
    title: "No stored IP addresses",
    text: "Visitors are counted with an anonymous ID that changes every day.",
  },
  {
    icon: EyeOff,
    title: "Form contents never read",
    text: "TrackZen sees that a form was sent, never what was typed into it.",
  },
];

export function Why() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <SectionTitle id="privacy-title">
            Simple to read. Respectful of your visitors.
          </SectionTitle>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
            Most analytics tools are built for analysts. TrackZen is built for
            the people who run the website.
          </p>
        </div>

        <div className="mt-12 overflow-hidden rounded-[1.75rem] ring-1 ring-foreground/8">
          <table className="w-full text-left text-sm sm:text-base">
            <caption className="sr-only">TrackZen compared with typical analytics tools</caption>
            <thead>
              <tr>
                <td className="hidden w-1/4 p-5 sm:table-cell" />
                <th scope="col" className="p-4 text-sm font-medium text-muted-foreground sm:p-5">
                  Typical analytics tools
                </th>
                <th scope="col" className="bg-primary/10 p-4 font-semibold sm:p-5">
                  TrackZen
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.topic} className="border-t border-foreground/8 align-top">
                  <th scope="row" className="hidden p-5 font-semibold sm:table-cell">
                    {row.topic}
                  </th>
                  <td className="p-4 text-muted-foreground sm:p-5">
                    <span className="mb-1 block text-xs font-semibold text-foreground sm:hidden">
                      {row.topic}
                    </span>
                    {row.typical}
                  </td>
                  <td className="bg-primary/10 p-4 sm:p-5">
                    <span className="flex gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary sm:mt-1" aria-hidden />
                      {row.trackzen}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="mt-10 grid gap-8 sm:grid-cols-3">
          {PRIVACY.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="size-6 text-primary" aria-hidden />
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-1 leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
