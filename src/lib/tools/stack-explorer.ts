export interface ExplorerLanguage {
  name: string;
  percentage: number;
}

export interface ExplorerProject {
  slug: string;
  name: string;
  tagline: string;
  status: string;
  divisionSlug: string;
  divisionName: string;
  stack: string[];
  languages: ExplorerLanguage[];
  tags: string[];
  docsCount?: number;
  releasesCount?: number;
  hasArchitecture: boolean;
}

export interface ExplorerSelection {
  languages: readonly string[];
  divisions: readonly string[];
  statuses: readonly string[];
  query: string;
}

export interface Facet {
  value: string;
  label: string;
  count: number;
}

export interface Aggregates {
  projectCount: number;
  documentedProjects: number;
  totalDocs: number;
  releasedProjects: number;
  totalReleases: number;
  architectureCount: number;
}

export function languageFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, number>();
  for (const project of projects) {
    for (const language of project.languages) counts.set(language.name, (counts.get(language.name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function divisionFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const project of projects) {
    if (project.divisionSlug.length === 0) continue;
    const entry = counts.get(project.divisionSlug);
    if (entry) entry.count += 1;
    else counts.set(project.divisionSlug, { label: project.divisionName, count: 1 });
  }
  return [...counts.entries()]
    .map(([value, entry]) => ({ value, label: entry.label, count: entry.count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function statusFacets(projects: readonly ExplorerProject[]): Facet[] {
  const counts = new Map<string, number>();
  for (const project of projects) counts.set(project.status, (counts.get(project.status) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: value.replace(/_/g, ' '), count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function filterProjects(projects: readonly ExplorerProject[], selection: ExplorerSelection): ExplorerProject[] {
  const languages = new Set(selection.languages);
  const divisions = new Set(selection.divisions);
  const statuses = new Set(selection.statuses);
  const query = selection.query.trim().toLowerCase();

  return projects.filter((project) => {
    if (languages.size > 0 && !project.languages.some((language) => languages.has(language.name))) return false;
    if (divisions.size > 0 && !divisions.has(project.divisionSlug)) return false;
    if (statuses.size > 0 && !statuses.has(project.status)) return false;
    if (query.length > 0) {
      const haystack = (project.name + ' ' + project.tagline + ' ' + project.tags.join(' ')).toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function aggregate(projects: readonly ExplorerProject[]): Aggregates {
  return {
    projectCount: projects.length,
    documentedProjects: projects.filter((project) => (project.docsCount ?? 0) > 0).length,
    totalDocs: projects.reduce((sum, project) => sum + (project.docsCount ?? 0), 0),
    releasedProjects: projects.filter((project) => (project.releasesCount ?? 0) > 0).length,
    totalReleases: projects.reduce((sum, project) => sum + (project.releasesCount ?? 0), 0),
    architectureCount: projects.filter((project) => project.hasArchitecture).length,
  };
}

export function languageShare(projects: readonly ExplorerProject[]): Facet[] {
  const totals = new Map<string, number>();
  for (const project of projects) {
    for (const language of project.languages) totals.set(language.name, (totals.get(language.name) ?? 0) + language.percentage);
  }
  const sum = [...totals.values()].reduce((total, value) => total + value, 0);
  if (sum === 0) return [];
  return [...totals.entries()]
    .map(([value, total]) => ({ value, label: value, count: Math.round((total / sum) * 100) }))
    .filter((facet) => facet.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
