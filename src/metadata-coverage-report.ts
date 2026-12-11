import type { Spinner } from "@salesforce/sf-plugins-core";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface MetadataCoverageReport {
  types: {
    [key: string]: {
      channels: Channels;
    };
  };
  versions: {
    selected: number;
  };
}

export interface Channels {
  unlockedPackagingWithoutNamespace: boolean;
  unlockedPackagingWithNamespace: boolean;
  sourceTracking: boolean;
  metadataApi: boolean;
  managedPackaging: boolean;
  classicUnmanagedPackaging: boolean;
  classicManagedPackaging: boolean;
  changeSets: boolean;
  apexMetadataApi: boolean;
}

const REPORT_URL =
  "https://developer.salesforce.com/docs/success/metadata-coverage-report/references/coverage-report";

export async function download(
  majorApiVersion: string,
  spinner?: Spinner
): Promise<MetadataCoverageReport> {
  spinner?.start(`Downloading Metadata Coverage Report v${majorApiVersion}`);
  try {
    // Past versions are archived under /vNN.0/, the current one only exists unversioned.
    const markdown =
      (await fetchText(
        `${REPORT_URL}/v${majorApiVersion}.0/metadata-coverage-report.md`
      )) ?? (await downloadCurrent(majorApiVersion));
    return {
      versions: { selected: Number(majorApiVersion) },
      types: parseReport(markdown),
    };
  } catch (e) {
    spinner?.stop("failed");
    throw e;
  } finally {
    spinner?.stop();
  }
}

async function downloadCurrent(majorApiVersion: string): Promise<string> {
  // The .md does not state its version, but the version picker in the .html does.
  const html = await fetchText(`${REPORT_URL}/metadata-coverage-report.html`);
  const current = /versions&quot;:\[\{&quot;id&quot;:&quot;v(\d+)/.exec(
    String(html)
  )?.[1];
  if (!current) {
    throw new Error("Failed downloading Metadata Coverage Report.");
  }
  if (current !== majorApiVersion) {
    throw new Error(
      `Metadata Coverage Report v${majorApiVersion} is not available. The latest is v${current}.`
    );
  }
  const markdown = await fetchText(`${REPORT_URL}/metadata-coverage-report.md`);
  if (!markdown) {
    throw new Error("Failed downloading Metadata Coverage Report.");
  }
  return markdown;
}

async function fetchText(url: string): Promise<string | undefined> {
  const response = await fetch(url);
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    throw new Error(
      `Failed downloading Metadata Coverage Report (HTTP ${response.status}): ${url}`
    );
  }
  return response.text();
}

const HEADER =
  /^\| Metadata Type +\| Metadata API +\| Source Tracking +\| Unlocked Packaging +\| 2GP[\w ]* +\| 1GP[\w ]* +\| ChangeSets? +\| Apex[\w ]* API +\|$/m;

export function parseReport(markdown: string): MetadataCoverageReport["types"] {
  if (!HEADER.test(markdown)) {
    throw new Error("Unexpected format of the Metadata Coverage Report.");
  }
  const supported = (cell: string) => cell.trim().startsWith("✔");
  const types: MetadataCoverageReport["types"] = {};
  for (const [, name, cells] of markdown.matchAll(
    /^\| \[`?(\w+)`?\]\([^)]*\) *\|(.*)\|$/gm
  )) {
    const [metadataApi, sourceTracking, unlocked, gp2, gp1, changeSets, apex] =
      cells.split("|");
    types[name] = {
      channels: {
        metadataApi: supported(metadataApi),
        sourceTracking: supported(sourceTracking),
        unlockedPackagingWithoutNamespace: supported(unlocked),
        // footnote 1: "can only be included in a package without a namespace"
        unlockedPackagingWithNamespace:
          supported(unlocked) && !unlocked.includes("<sup>1</sup>"),
        managedPackaging: supported(gp2),
        classicManagedPackaging: supported(gp1),
        // shortcut: the report has no separate 1GP unmanaged column (differs for ~6 types in v68), revisit if Salesforce adds one.
        classicUnmanagedPackaging: supported(gp1),
        changeSets: supported(changeSets),
        apexMetadataApi: supported(apex),
      },
    };
  }
  if (!Object.keys(types).length) {
    throw new Error("Unexpected format of the Metadata Coverage Report.");
  }
  return types;
}

export async function load(majorApiVersion: string) {
  const reportPath = getLocalReportPath(majorApiVersion);
  if (existsSync(reportPath)) {
    return JSON.parse(readFileSync(reportPath, "utf8"));
  }
  throw new Error("Failed loading local Report");
}

export async function store(report: MetadataCoverageReport) {
  const majorApiVersion = String(report.versions.selected);
  mkdirSync(getStorageDirectory(), { recursive: true });
  writeFileSync(getLocalReportPath(majorApiVersion), JSON.stringify(report));
}

function getStorageDirectory() {
  return join(dirname(new URL(import.meta.url).pathname), "..", "data");
}

function getLocalReportPath(majorApiVersion: string): string {
  return join(getStorageDirectory(), `report-${majorApiVersion}.json`);
}
