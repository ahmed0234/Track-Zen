import { BadgeCheck, Link2, Megaphone } from "lucide-react";

import { Chapter, Note, Panel } from "./chapter";
import { SourcesExplorer } from "./sources-explorer";

export function SourcesChapter() {
  return (
    <Chapter
      id="sources"
      title="Where do your visitors come from?"
      description={
        <p>
          Google, an ad, your Yelp page, an Instagram post, a ChatGPT answer or
          a bookmark. TrackZen works out what brought each visit on its own,
          with nothing to set up.
        </p>
      }
      points={[
        {
          icon: Megaphone,
          title: "Paid clicks spotted",
          text: "Visits from Google, Microsoft, TikTok and LinkedIn ads are marked as paid automatically.",
        },
        {
          icon: Link2,
          title: "Tracking links for the rest",
          text: "Instagram bios, stories and emails often hide where a visit came from. Make a tagged link in seconds and those visits are credited properly.",
        },
        {
          icon: BadgeCheck,
          title: "Nothing guessed",
          text: "A visit is only credited to a platform when there is proof it came from there.",
        },
      ]}
    >
      <Panel>
        <SourcesExplorer />
        <Note className="mt-5">
          Platforms are the exact place a visit came from. Channels group them:
          Google Search and Bing are both organic search, Yelp and your Google
          Business Profile are business listings.
        </Note>
      </Panel>
    </Chapter>
  );
}
