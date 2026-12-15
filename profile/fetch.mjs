import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const OUTPUT_PATH = resolve(__dirname, 'data', 'github.json');

const GRAPHQL_QUERY = `
  query($login: String!) {
    user(login: $login) {
      login
      name
      followers {
        totalCount
      }
      pullRequests {
        totalCount
      }
      issues {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalRepositoryContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: STARGAZERS, direction: DESC }) {
        totalCount
        nodes {
          name
          stargazerCount
          isPrivate
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

function computeStreaks(days) {
  let longest = { count: 0, start: null, end: null, dates: [] };
  let running = { count: 0, start: null, end: null, dates: [] };

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (running.count === 0) running.start = day.date;
      running.end = day.date;
      running.count += 1;
      running.dates.push(day.date);
      if (running.count > longest.count) {
        longest = { ...running, dates: [...running.dates] };
      }
    } else {
      running = { count: 0, start: null, end: null, dates: [] };
    }
  }

  let current = { count: 0, start: null, end: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    // Allow today to have 0 contributions so an active streak ending yesterday still counts.
    if (days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
      idx -= 1;
    }
    while (idx >= 0 && days[idx].contributionCount > 0) {
      current.end = current.end ?? days[idx].date;
      current.start = days[idx].date;
      current.count += 1;
      idx -= 1;
    }
  }

  return { current, longest };
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN found; skipping GitHub fetch (renderer will use sample data).');
    return;
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('Missing "username" in profile/config.json');
  }

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({
      query: GRAPHQL_QUERY,
      variables: { login: username },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const cal = user.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks.map((week) =>
    week.contributionDays.map((day) => ({
      date: day.date,
      contributionCount: day.contributionCount,
      contributionLevel: day.contributionLevel,
    }))
  );
  const allDays = weeks.flat();
  const streaks = computeStreaks(allDays);

  const repoNodes = user.repositories.nodes ?? [];
  const totalStars = repoNodes.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0);

  const langTotals = new Map();
  for (const repo of repoNodes) {
    for (const edge of repo.languages?.edges ?? []) {
      const name = edge.node?.name;
      if (!name) continue;
      const existing = langTotals.get(name) ?? { name, size: 0, color: edge.node.color ?? null };
      existing.size += edge.size ?? 0;
      langTotals.set(name, existing);
    }
  }

  const languages = [...langTotals.values()].sort((a, b) => b.size - a.size);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    stats: {
      commits:
        (user.contributionsCollection.totalCommitContributions ?? 0) +
        (user.contributionsCollection.restrictedContributionsCount ?? 0),
      prs: Math.max(
        user.contributionsCollection.totalPullRequestContributions ?? 0,
        user.pullRequests?.totalCount ?? 0
      ),
      issues: Math.max(
        user.contributionsCollection.totalIssueContributions ?? 0,
        user.issues?.totalCount ?? 0
      ),
      stars: totalStars,
      repos: user.repositories.totalCount ?? repoNodes.length,
      followers: user.followers?.totalCount ?? 0,
    },
    languages,
    calendar: {
      totalContributions: cal.totalContributions ?? 0,
      weeks,
      streaks,
    },
  };

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for ${username} to ${OUTPUT_PATH.replace(ROOT + '\\', '')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
