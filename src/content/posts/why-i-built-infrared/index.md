---
title: why I built infrared, ground control for my stack
description: "I wanted to see my whole stack in one place, and know where to look when something broke. So I built infrared, and then made it something anyone can run."
searchTitle: "infrared: open-source stack monitoring on Cloudflare"
searchDescription: "Open-source monitoring that runs in your own Cloudflare account. One live map, from commit to live, with your sites and apps checked every minute."
published: 2027-01-01
topics: [web-development, cloud]
cover: "./cover.png"
coverAlt: "Two projects on infrared's live map. Compass docs is operational from its GitHub repository through to docs.example.com. Below it, Inkwell's website is in an outage and its last release has failed"
related:
  - leadlens-email-previews-and-linting-for-marketo-inside-vs-code
  - leaving-wordpress-for-the-edge
draft: false
---

Ground control doesn't fly the rocket. It watches every system at once, notices when something's wrong, and knows where to look.

I built infrared because I wanted that for everything I run.

I have a growing number of websites and apps, and each one depends on a chain of other things: the code, the build that ships it, the platform that hosts it, the domain, the jobs that run overnight. Each of those reports its health somewhere different. Checking on everything meant remembering where to look, then looking, one dashboard at a time. The tools that could show me the whole picture usually meant paying for several.

So I built my own. [infrared](https://infrared.harrisonjennings.au/) is an open-source monitoring tool that puts your whole stack on one live map, from the code to the page people visit. When something breaks, it emails you and shows you what changed.

It took about four months, from the first plans to the public release, and it's the biggest thing I've ever built. This is the story of why it exists, how it works, and the decisions that made it what it is.

## working out what I wanted to see

It started with my bookmarks bar, which had got out of control.

Every new site or app added a few more places I had to remember to check. The repository. The build history. The hosting dashboard. The uptime monitor. The marketplace listing. No single one of them was a problem. Together they were a chore, and the thing about a chore like that is you only find out you skipped it when something has been broken for three days.

What I had in my head was a control room: every site and app I run, on one screen, in real time. I also wanted it without paying an arm and a leg.

So before I built anything, I spent a good while working out what I actually wanted to see, and why. That sounds obvious. It's also the step that's easiest to skip, because "a dashboard with everything on it" feels like a specification until you try to draw one.

I looked at plenty of commercial tools to see how they worked, and cherry-picked the parts I liked. Some were great at uptime. Some were great at deployments. Some had lovely status pages. What I kept running into was that each one covered a part of the stack, and joining the parts up was still my job.

Then I sketched. Rough visuals of how the pieces might fit together, a rough architecture underneath them, and a plan for tackling it in stages.

![A hand-drawn sketch. The top half shows projects as rows of boxes, from code to build to what it runs on to what people see, with one site circled in red and the note "it's down. now where do I look??". The bottom half shows a checker that runs every minute, feeding a history, a control room and a status page, with the note "who watches this thing?"](./first-sketch.png 'The original went out with the recycling, so this is a redraw. The question in red is the one that stuck.')

The most useful thing to come out of all that was one question. Most monitoring tools are built to answer _is it up?_ I wanted something that could answer the next one: _if it isn't, where do I look?_

## what infrared is

infrared watches your sites and apps, and everything behind them, and draws it all as a live map.

It checks each address every minute. It follows each change from the commit, through the build, to the version that's live. It listens for your scheduled jobs, keeps an eye on your domains and certificates, and reads the status pages of the platforms you depend on. When something breaks, it opens an incident, sends an email, and gathers up what was happening at the time. A public status page tells everyone else, and you set it up, deploy it and check its health with its own command-line tool.

That makes it a monitoring engine, an incident log, a map, a public status page, a command-line interface and a documentation site. I did say it was the biggest thing I've ever built.

It runs in your own Cloudflare account, it's free and open source under the MIT licence, and there's a [demo you can click around right now](https://infrared.harrisonjennings.au/demo/) without installing anything. The made-up company in it is having a bad morning.

## one map, from commit to live

The map is the product. Everything else hangs off it.

Each project is one frame, made up of nodes, and you read it from left to right:

![A project called Inkwell on infrared's map. A GitHub repository branches to a Workers Builds deploy, then a Cloudflare Worker, then inkwell.example.com, which is in an outage; and to a failed GitHub Actions release, then listings on the VS Code Marketplace and Open VSX, the second one behind](./one-project.png 'One project in the demo. The website is down, the last release failed, and one marketplace is a version behind.')

- **Repository:** where the code lives, with its latest commit and whether its tests passed.
- **Delivery:** what builds and ships it, and how the last run went.
- **Runtime:** where it runs, and which version is being served.
- **Endpoint:** the address people visit, checked every minute.
- **Listing:** a package or extension on a marketplace, and whether it matches your latest release.

The lines between them matter as much as the nodes. In that screenshot you can see, without reading a word, that the website's outage sits at the far end of a deploy that worked, and that a separate release failed on its way out the door. Those are two different problems. In a list of alerts, they'd look like one very bad day.

If one of the platforms underneath is having trouble, that shows up on the pieces that depend on it. That's what the small amber chip on the Cloudflare Worker is: Cloudflare is reporting a problem, right where it might matter.

### following one change

You can also pick a single commit and follow it all the way out.

![A panel following one commit in the Inkwell project. CI didn't run, the deploy, version and first check passed, and the release failed. Below, the same story for each part of the project, with times](./one-commit.png 'One commit, start to finish. It deployed, and the site still answered a minute later. It says "Live on 0 of 1 runtime" because the deploy has since been rolled back.')

Did the tests pass? Did it deploy? Which version went live? Did the site still answer afterwards? Did the release make it to the marketplaces? I used to answer those by opening four tabs. Now it's one panel, and the parts of the map that commit touched light up behind it.

### a page for every project

The map shows you now. Each project also has its own page, which shows you how it's been going.

![Inkwell's project page over 30 days: 99.85% availability, 6 deploys, 2 incidents, a median of 5 minutes from commit to live, and 2 releases. Below, a strip marks each day's deploys, releases and downtime](./project-page.png 'A month of Inkwell. Dots are deploys, diamonds are releases, and the red bars are downtime.')

At the top are its availability, deploys, incidents and releases over the last 7, 30 or 90 days, and the median time from a commit to it being live. Under that is a strip of days, so you can see at a glance whether the bad ones line up with the busy ones. Then comes the project's full history on one timeline: every commit, deploy, release, incident, maintenance window and provider problem, newest first.

It's the page I'd open when someone asks "has this been flaky lately, or does it just feel that way?"

### a map you write down

infrared doesn't guess what your stack looks like. You describe it, in one file called `topology.yml`. This is the part that describes Inkwell, the project in those screenshots:

```yaml title="topology.yml"
projects:
  - id: inkwell
    label: Inkwell
    repository: example-org/inkwell
    nodes:
      - id: inkwell-repo
        kind: repository
        label: inkwell
        source: { connector: github }

      # The website: Workers Builds deploys it to a Cloudflare Worker.
      - id: inkwell-build
        kind: delivery
        label: Deploy main
        pipeline: workers-builds
        source: { connector: github, worker: inkwell }
      - id: inkwell-worker
        kind: runtime
        label: inkwell
        platform: cloudflare-workers
        source: { connector: cloudflare, worker: inkwell }
      - id: inkwell-endpoint
        kind: endpoint
        label: inkwell.example.com
        monitor: inkwell

      # The extension: each release goes to both marketplaces.
      - id: inkwell-release
        kind: delivery
        label: Release
        pipeline: github-actions
        source: { connector: github, workflow: release.yml }
      - id: inkwell-vscode
        kind: listing
        label: atlas.inkwell
        marketplace: vscode-marketplace
        extension: atlas.inkwell
      - id: inkwell-openvsx
        kind: listing
        label: atlas/inkwell
        marketplace: open-vsx
        extension: atlas.inkwell
    edges:
      - { from: inkwell-repo, to: inkwell-build, relationship: deploys-through }
      - { from: inkwell-build, to: inkwell-worker, relationship: deploys }
      - { from: inkwell-worker, to: inkwell-endpoint, relationship: serves }
      - { from: inkwell-repo, to: inkwell-release, relationship: deploys-through }
      - { from: inkwell-release, to: inkwell-vscode, relationship: publishes }
      - { from: inkwell-release, to: inkwell-openvsx, relationship: publishes }

monitors:
  - id: inkwell
    label: Inkwell website
    project: inkwell
    url: https://inkwell.example.com/
    assertion:
      type: html
      selector: 'link[rel="canonical"]'
      attribute: href
      equals: https://inkwell.example.com/
      maxBytes: 32768
```

The nodes are what you see on the map, the edges are the lines between them, and each `source` says where a node gets its status from. Because it's a file, it lives in a repository and gets reviewed like any other change.

It's also compiled, not just read. When you build, infrared validates the file against a [JSON Schema](https://infrared.harrisonjennings.au/docs/reference/topology/): every field, type and allowed value, with unknown fields refused rather than ignored. Then it checks what a schema can't. Does every edge join two nodes that exist? Does every monitor belong to exactly one endpoint? Has somebody pasted in something that looks like an API key?

If any of that is wrong, the build fails, nothing is deployed, and it tells you where to look:

```text
Topology is invalid:
  - Edge inkwell-build -> inkwell-wroker in project "inkwell" ends at unknown node "inkwell-wroker"
```

Only a valid topology ever reaches the Worker, bundled with it as compiled JSON. A typo is a failed build, not a site that quietly stopped being watched.

If you'd rather not write YAML by hand, and I wouldn't blame you, there's a [topology builder](https://infrared.harrisonjennings.au/builder/). You fill in a form, it draws the map as you go, and it runs the same schema and the same compiler in your browser, so it catches the same mistakes before you've saved the file.

## when something breaks

Every minute, infrared sends each address a `GET` request and gives it up to ten seconds to answer properly. By default, that means a successful status code. But plenty of broken pages answer with a cheerful 200, so a monitor can also check what came back. Inkwell's looks for the right canonical link in the HTML, which catches a parked domain or a host's placeholder page as well as an outage.

A single failed check doesn't mean much. Networks hiccup. So by default infrared marks the site as suspect, waits a minute and checks again. Two failures in a row open an incident. Two passes in a row close it.

You get one email when it opens and one when it recovers. Not one every five minutes in between. If you've ever muted an alert because it wouldn't stop, you know why.

The Monitors page keeps the running record of all this:

![The Monitors page: seven monitors with their status, availability, a line of response times, a bar for each half hour of checks, and when each was last checked. Inkwell is in an outage, one site is suspect and one is in maintenance](./monitors.png 'Every monitor in the demo over 24 hours. One is down, one has failed a single check, and one is in planned maintenance.')

You can look back over anything from an hour to 90 days. Each monitor also has its own page, with its median and 95th percentile response times, its latest failed checks and why they failed.

Then there's the part I built all of this for.

![An incident's Where to look panel. What infrared saw: the last pass, the first failure, certificate, DNS and scope. Links to the logs, builds, commits and site. Below, Happening at the same time lists a deploy 8 minutes before the incident, a rollback 17 minutes after it opened, and a Cloudflare incident that began 25 minutes before](./where-to-look.png 'Where to look, and what else was going on.')

This is the demo's outage. The top half is what infrared knows: when the site last answered, what went wrong, that its certificate and DNS are fine, and that nothing else it watches has failed. Beside that are links straight to the logs, the builds and the commits.

The bottom half is what was _happening at the same time_. Eight minutes before the site went down, someone deployed a change. Case closed, surely.

Except Cloudflare had started reporting errors 25 minutes before the incident opened. And 17 minutes into it, somebody did the sensible thing and rolled back to the previous version, which had been running happily for almost five days. The site is still down.

So maybe it wasn't the deploy after all.

That's why infrared never tells you the cause. It shows you what overlapped, in order, on the path that failed. A tool that confidently blamed the deploy would have sent you off to debug a perfectly good commit about fonts.

## the things that fail quietly

A website going down is at least obvious. Somebody will tell you, usually in capital letters.

The failures that worry me more are the quiet ones.

If you work in marketing, picture the nightly job that imports leads into your automation platform. One night it stops. There's no error page, because there's no page. Nothing turns red. On Thursday someone asks why the webinar follow-up went to eleven people.

You can't catch that by checking a website. You catch it by expecting to hear from something, and noticing when you don't. infrared calls that a heartbeat:

```yaml title="topology.yml"
heartbeats:
  - id: lead-import
    label: Lead import
    project: marketing-data
    on: import-worker
    reporter: import-job
    cron: '30 2 * * *'
    timezone: Australia/Melbourne
    grace: 15m
```

The job sends a short signed message when it runs. If 2:45 am comes and goes without one, that's an incident, with an email, before anyone's had breakfast. If the job runs but fails, it can say so, and its error comes along with it.

![The demo's three heartbeats: Session cleanup and Sitemap refresh have reported, and Nightly import has failed. Each has its schedule, how often it was on time, and a bar for each time it was due in the last 14 days](./heartbeats.png 'Three scheduled jobs in the demo, and a fortnight of whether each one turned up.')

This site uses it. Two scheduled jobs run behind harrisonjennings.au, one to clean up old consent records and one to refresh the contributions graph on the home page, and both now report to infrared every time.

Domains and certificates are the same kind of problem on a slower clock. Nothing is wrong until the day everything is. So infrared reads them from public records, and emails you well before a domain runs out, or if a certificate should have renewed by now and hasn't. It also tells you if a domain's name servers change, which is either something you did or something you'd very much like to know about.

## telling everyone else

When something's down, two groups of people want to know: you, and everyone who uses it.

infrared has a [public status page](https://status.harrisonjennings.au/) for the second group. Mine is live, and it's the one I point people to.

![My public status page: all systems operational, with 90-day histories for this website, its design system and Leadlens](./status-page.png 'My own status page. The grey is the time before infrared was watching.')

Nothing appears on it unless you choose to list it, under whatever name makes sense to the people reading.
While an incident is open, you can post updates to it, and keep separate private notes for yourself. "We're looking into it" is an update. "I have no idea why this is happening" is a note.

Both go on the incident's timeline, along with everything infrared recorded for itself:

![The timeline of Inkwell's open incident. A deploy at 9:21 am, the first failed check at 9:28, the incident and its alert email at 9:29, an Investigating update, a private internal note, an Identified update blaming the last deploy, a rollback at 9:46, and then: Still failing](./timeline.png 'The whole incident, in order. The two updates are public, and the striped note is private.')

It's worth reading that one from top to bottom. The private note says the last deploy is the likely cause. Four minutes later a public update says so, as a fact. They roll it back, and the last line reads "Still failing".

It's an easy mistake to make in the middle of a bad morning, and it's why notes and updates are separate: a hunch belongs in a note until the checks agree with it. The checks get the last word, too. You can post an update marked Resolved, but the incident stays open until the site passes again.

If you're about to break something on purpose, you can schedule a maintenance window. Checks keep running, but nobody gets an alert, and it doesn't count against your uptime. And when somebody asks how reliable the site has been, there are 30 and 90 day figures to export or print, so the answer can be something better than "pretty good, I think".

## the decisions that shaped it

Most of the work in infrared wasn't writing features. It was deciding how they should behave. Four of those decisions did more to shape it than anything else.

### only two things can raise the alarm

infrared reads a lot: commits, tests, deploys, versions, provider incidents. It could send an alert for any of them.

It doesn't. Only two things can open an incident: an address that stops answering properly, or a scheduled job that doesn't do what it said it would. Everything else is context.

So if a deploy fails but the old version is still happily serving visitors, you'll see it on the map, in red, and your inbox stays quiet. The trade-off is that you do have to look at the map to find out. I decided that was the right way around. An alert should mean that something people rely on isn't working. Once alerts start meaning "here's some news", you stop reading them.

### every piece speaks only for itself

A deploy crosses several systems. The code is on GitHub, the tests run there too, and then Cloudflare builds it and ships it. It's tempting to show all of that as one thing called "the deploy", with one status.

An early design did. A test that failed on GitHub showed up against Cloudflare, because they were part of the same flow. It was tidy, and it would have sent you to exactly the wrong dashboard.

So each piece on the map now reports only on its own system. If GitHub's tests fail, GitHub's node says so and Cloudflare's doesn't. The line between them tells the story, and the place that's red is the place to go.

### "I don't know" is a real answer

Dashboards love green. If nothing has gone wrong, everything must be fine.

But "nothing has gone wrong" and "nobody has checked" are very different things. If nothing is reading a part of your stack, infrared draws it with a dashed outline, not a green tick. If a provider's status page can't be read, it says that rather than assuming the best. And if a scheduled job goes quiet, infrared says that the job _didn't report_, not that it didn't run, because it can't know that. The job might have worked perfectly and failed to mention it.

It's a small distinction in the wording and a big one at 2 am.

### it can't know every tool, so anything can report in

infrared reads some tools directly: GitHub, Cloudflare, Vercel, npm, the VS Code Marketplace and a few others. I could have kept adding to that list forever, and somebody's stack would still have had something in it I'd never heard of.

So there's a way in for everything else: a small inbound API. A GitLab pipeline, a deploy script on a server or a cron job can tell infrared "this build passed", "this version is live" or "this job ran", and it then sits on the map beside the tools infrared knows by name.

You name the reporter in the topology, point its nodes at it, and give it a key of its own. After that, a report is a signed `POST`:

```sh title="report-deploy.sh"
body='{"type":"run","id":"1042","node":"api-deploy","kind":"deploy","name":"Deploy production","state":"passed"}'
t=$(date +%s)
sig=$(printf '%s.%s' "$t" "$body" | openssl dgst -sha256 -hmac "$INFRARED_REPORT_KEY" -r | cut -d' ' -f1)

curl -fsS -H "Infrared-Signature: t=$t,v1=$sig" -H 'content-type: application/json' \
  --data "$body" https://ops.example.com/hooks/events/gitlab-ci
```

The key itself is never sent. What travels is an HMAC-SHA256 signature over the time and the body together, so changing either one breaks it. That matters because `/hooks/*` is the one part of the private Worker that sits outside the login, and anyone on the internet can knock on it.

So the order of the checks is deliberate. infrared caps the size of the body, then compares the signature in constant time, before it parses anything or touches the database. A report signed more than five minutes ago is refused, so a captured one can't be replayed later. Then come the rate limits, then strict validation, then scope: a reporter can only write to the nodes that name it. Sending the same report twice changes nothing, so a script can safely retry.

That one decision turned an endless job into a finished one.

## how it runs

infrared is built on [Cloudflare Workers](https://workers.cloudflare.com/), so there's no server to patch and no database to babysit. It's TypeScript throughout, and it's split into two Workers.

The private one serves the dashboard, which is a React app, and its API, and it runs all the schedules. It sits behind Cloudflare Access, which handles the login. The Worker then verifies Access's signed token on every API request as well, so if someone removes or misconfigures the login, the API locks up instead of opening up.

The public one renders the status page, and that's all it does.

![How infrared is built, inside one Cloudflare account. The private infrared Worker takes signed webhooks and reports at /hooks, and serves the dashboard and its API behind Cloudflare Access. Both use a D1 database that holds the full history. Four Workflows run on their own schedules: CloudflareRead and GitHubReconcile every 15 minutes, ProviderStatus every 5 minutes, and MonitorCycle every minute, which checks the sites, judges heartbeats, sends email, publishes a snapshot and pings a watchdog. The snapshot goes to Workers KV, the only thing the separate, public status Worker can read.](./architecture.svg 'Everything inside the brick line runs in your own Cloudflare account.')

### inside one minute

The schedules are [Cloudflare Workflows](https://developers.cloudflare.com/workflows/), which run a job in durable steps and retry a step that fails. `MonitorCycle` starts a new instance every minute, and each one does the same things in the same order:

1. **Check** every monitor at once.
2. **Record** the results, any change of state, any incident that opened or closed, and the emails to send.
3. **Judge** any heartbeats that are due.
4. **Send** the queued emails.
5. **Publish** a fresh snapshot for the status page.
6. **Ping** the outside watchdog, last of all, so a ping means the whole cycle finished.

The second step is the one everything else rests on. Each cycle's check results, incidents and queued emails are written to D1, Cloudflare's SQLite database, in a single atomic batch. Either all of it is saved or none of it is. Each cycle is also identified by the minute it was scheduled for. So if one falls over halfway and is retried, it can see which monitors already have a result for that minute, and skip them. A retry can't count the same failure twice, or open a second incident for the same outage.

Monitoring tools have to be right on the days when everything else is going wrong, so infrared is built to be interrupted.

The other three Workflows gather context. `ProviderStatus` reads the providers' status pages every five minutes. GitHub tells infrared about most things as they happen, through signed webhooks, and `GitHubReconcile` reads it again every fifteen minutes in case one went missing. `CloudflareRead` does the same for Workers, and also runs straight after a deploy.

The status page never touches any of that. Each cycle copies an approved list of fields into a snapshot in Workers KV, and that snapshot is the only thing the public Worker can read.

### why 24 monitors

There's a limit of 24 monitors, which looks arbitrary and isn't. A cycle has to finish inside its own minute, even on a terrible day when every single check times out. A Worker can wait on six connections at a time, and each check gets up to ten seconds. Twenty-four monitors is four waves of six, or 40 seconds at the very worst, which leaves 20 to save the results and send the emails. I'd rather have a limit I can explain than a promise that falls over on the one day it matters.

### what it costs

It needs Cloudflare's Workers Paid plan, which is US$5 a month for your whole account. With six monitors, infrared uses a few percent of what that includes, so if you're already on the plan it will probably add nothing to your bill.

It also counts its own usage and shows you, because a monitoring tool that surprises you with an invoice has rather missed the point:

![The System page's Usage tab. Workflow steps, requests, D1 rows written and read, and alert emails, each shown against a day's share of what Workers Paid includes. The highest is Workflow steps, at 11 percent, and all are on track](./usage.png 'Nearly a full day of the demo, with seven monitors. The biggest number is 11% of what the plan includes.')

That shaped the design too. Workflow steps are the allowance infrared uses the most of, so the whole cycle runs as one step rather than one for each monitor. Watching twenty sites takes no more steps than watching two.

## what it refuses to do

Ground control doesn't fly the rocket, and neither does infrared.

To draw that map, it has to be let into a lot of places. That's an uncomfortable thing to ask, and I thought about it from the other side: what would I want to know before I gave somebody else's tool access to my code and my hosting?

**It never changes anything.** Every connector is read-only. infrared can see that a deploy failed, but it can't redeploy it, roll it back or touch your code.

**It won't accept more access than it needs.** This is my favourite one. If you give the GitHub connector extra permissions, by accident or out of generosity, it notices and refuses to run until you take them away.

**The public page has nothing to leak.** The status page doesn't have access to the database, or to any passwords or keys. All it can see is a small snapshot, built from a list of approved fields. Your addresses, error messages and private notes aren't hidden from the public page. They were never there.

**It doesn't take anyone's word for it.** Everything that arrives from outside, from GitHub's webhooks to your own scripts' reports, has to be signed. If the signature is wrong, infrared doesn't read any further. And if a key does leak, it can only affect the nodes and jobs that belong to it.

**It doesn't phone home.** There's no telemetry and no infrared account. I don't know who's running it, and I've no way to find out.

All of this did make it slower to build. It also made it simpler to reason about. When each part can only do one narrow thing, there are far fewer ways for it to go wrong.

:::note
The full threat model is in [infrared's security docs](https://infrared.harrisonjennings.au/docs/reference/security/), including what it doesn't protect you from. If you're going to let something into your stack, that second list is the one to read first.
:::

## from my tool to yours

For most of its life, infrared had one user.

About three months in, I realised that very little of it was specific to me. The more time I spent on it, the more obvious it became that anyone with a handful of sites and apps had the same problem, whether they were a developer or a marketer who'd accidentally become responsible for a stack. So I decided to open source it.

It turned out that "works for me" and "works for you" are two quite different products. My settings were woven all the way through it, and nobody else had a way to install it. Working that out was a proper pivot.

The obvious route was a "Deploy to Cloudflare" button: one click, and you have your own copy. I liked the idea, but it didn't fit. infrared also connects to GitHub and Resend, and one button couldn't set those up for you. And a copy is just that. It never hears about the next version.

So infrared became an npm package, which was something I'd never done before:

```sh
$ npm create infrared my-infrared
$ cd my-infrared
$ npm install
$ npx wrangler login
$ npx infrared setup
```

What you get is a small repository of your own that holds your settings and your map, and nothing else. infrared itself is a dependency. When there's a new version, you get a pull request, and when you merge it, it deploys.

### the command-line interface

That last line, `npx infrared setup`, does more than it looks. A package can hand you the code, but somebody still has to create the databases, write the configuration and get it deployed. When I was the only user, that could be me. For everyone else, it had to be a command.

So infrared has its own command-line interface:

- **`infrared setup`** asks a few questions, then creates the databases and storage and writes your settings. You can run it again at any time. It finds what's already there, keeps it, and never deletes anything.
- **`infrared build`** compiles your topology and generates the Cloudflare configuration from it, so there's no config to maintain by hand.
- **`infrared deploy`** builds, updates the database, then ships the new version. If the database update fails, the deploy stops, so new code never meets an old database.
- **`infrared preview`** puts up a private copy of your dashboard with your own projects on it and 90 days of made-up history, so you can try a change without going near the real thing.
- **`infrared doctor`** checks the whole install and changes nothing. Do the databases exist? Are the secrets set? Is the dashboard actually behind the login? Is the status page actually public?
- **`infrared teardown`** deletes the Workers, databases and storage it created. It lists them all first, and makes you type the install's name before it touches anything.

Underneath, it drives Wrangler, Cloudflare's own command-line tool, with the login you already have, so there's no infrared account to create and no installer service in the middle.

Teardown might seem like an odd thing to put effort into. I think it's only polite: if I'm going to ask you to try something, it should be just as easy to leave.

### publishing it

I'd braced for publishing to npm to be painful, because my last experience of publishing anything was [Leadlens](/blog/leadlens-email-previews-and-linting-for-marketo-inside-vs-code/) on the VS Code Marketplace. That involved Azure accounts, access policies, and provisioning services I didn't want in order to get permissions I couldn't find. It was a nightmare. npm was simple and intuitive, and I kept waiting for the catch.

Then I did the thing I'd recommend to anyone releasing anything: I installed it from scratch, following my own guide, as though I'd never seen it before. The guide had steps in the wrong order. One command couldn't work until a later one had run. The health check complained about an install that was perfectly healthy. I fixed all of it, then deleted the whole thing.

### try before you install

A full install takes about an hour, most of it waiting for DNS and email verification. That's a lot to ask of someone who's only curious.

So there's [a demo](https://infrared.harrisonjennings.au/demo/), and it isn't a video or a set of mocked-up screens. It's infrared's real Worker code, running entirely in your browser tab, with SQLite compiled to WebAssembly standing in for the database, and a pretend internet to check. Every minute it runs a real cycle, finds that the same poor website is still down, and records it. Refresh the page and it starts again.

### a word on how it was made

I had Claude Code alongside me for this one, as I have with other projects here. The architecture, the scope and the decisions in this post are mine, and so was a great deal of code review: reading what was written, questioning it, and changing it until I was happy to put my name to it. If I'm going to ask you to connect something to your stack, I need to know how it works all the way down.

## who watches infrared?

There's an obvious hole in all of this. infrared runs on Cloudflare. If Cloudflare goes down, infrared goes with it, and it can't very well email you to say so.

So something else has to watch it. At the end of every cycle, infrared can ping an outside service of your choice. If the pings stop, that service raises the alarm. Mine is [Better Stack](https://betterstack.com/), which I was using before any of this started.

I kept it deliberately. I ran the two side by side for about two weeks, then blocked one of my own sites for ten minutes to see what each would make of it. infrared recorded ten minutes of downtime. Better Stack's free plan, which checks every three minutes, recorded eight. But Better Stack confirms an outage from several places around the world, and infrared only looks from one. They're good at different things, so I use both. There's a [fuller comparison](https://infrared.harrisonjennings.au/compare/better-stack/) on infrared's site, including when you should pick Better Stack instead.

You can also run a drill. infrared will fake an outage, open a real incident, send the real emails, recover, and then remove every trace from your figures. It's a fire alarm test, and like a fire alarm test, the time to find out it doesn't work isn't during a fire.

The rest of the time, it just watches. This is what Leadlens looks like on my own map:

![Leadlens on my own infrared map. Its GitHub repository branches to a Workers Builds deploy, a Cloudflare Worker and leadlens.harrisonjennings.au, which is operational; and to a GitHub Actions release, then listings on the VS Code Marketplace and Open VSX, both matching the latest release](./leadlens-on-my-map.png 'Leadlens on my own map: one repository, one website and two marketplaces.')

Its website goes one way and its VS Code extension goes the other, from the same repository to two marketplaces. That used to be five bookmarks.

## what it doesn't do

I'd rather you found these out here than an hour into installing it:

- **It checks from one place.** If you need to know whether your site is slow in Frankfurt, you need something else.
- **It alerts by email.** There's no SMS, no Slack and no on-call roster.
- **It stops at 24 monitors,** for the reasons above.
- **It needs Cloudflare.** The sites it watches can be hosted anywhere, but infrared itself can't.
- **It isn't for logs or server metrics.** It'll take you to your logs. It won't replace them.

It's also a personal project that I look after in my own time. I use it every day, so I have every reason to keep it working, but it doesn't come with a support team.

## what I learned

**Decide what you want to see before you decide what to build.** The planning felt slow at the time. Everything that turned out well can be traced back to it.

**Being down is the start of the question.** Knowing that something broke is easy, and plenty of tools will tell you. Knowing where to look is what gives you your evening back.

**Say what you saw, not what you think.** "This was deployed eight minutes earlier" is useful. "This deploy broke your site" is a guess in a confident voice.

**Doing a lot only works if each part does very little.** infrared covers a wide area for something one person looks after. It holds together because every piece is narrow, and most of them aren't allowed to do anything interesting.

**Install your own software.** Properly, from nothing, following your own instructions. It's humbling, and it's the best hour you'll spend on it.

## have a look around

My bookmarks bar is much shorter these days. There's one for infrared, and a few for things that have nothing to do with work.

If you've got a few too many of your own, the quickest way to see whether this would help is to go and poke at the demo. See if you can work out what's wrong with Inkwell.

[try the demo](https://infrared.harrisonjennings.au/demo/) · [visit the site](https://infrared.harrisonjennings.au/) · [view on GitHub](https://github.com/harrison-jennings/infrared)
