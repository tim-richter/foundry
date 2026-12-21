// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

export default defineConfig({
  site: "https://tim-richter.github.io",
  base: "/foundry",
  integrations: [
    starlight({
      title: "Foundry plugins",
      description: "User guides for Calendry, Jukebox and Shopkeep, modules for Foundry VTT.",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/tim-richter/foundry" }],
      editLink: { baseUrl: "https://github.com/tim-richter/foundry/edit/master/apps/docs/" },
      sidebar: [
        {
          label: "Calendry",
          items: [
            { label: "Overview", slug: "calendry" },
            {
              label: "Start",
              items: ["calendry/installation", "calendry/getting-started"],
            },
            {
              label: "At the table",
              items: [
                "calendry/date-bar-and-time-controls",
                "calendry/month-window-and-events",
                "calendry/journal-date-links",
                "calendry/new-day-card",
              ],
            },
            {
              label: "Setting up",
              items: [
                "calendry/choosing-a-calendar",
                "calendry/calendar-editor",
                "calendry/scene-darkness",
                "calendry/combat-time",
                "calendry/settings",
              ],
            },
            {
              label: "Advanced",
              collapsed: true,
              items: [
                "calendry/sharing-and-adding-calendars",
                "calendry/importing-from-simple-calendar",
                "calendry/simple-calendar-compatibility",
                "calendry/api-and-hooks",
                "calendry/troubleshooting",
              ],
            },
          ],
        },
      ],
    }),
  ],
});
