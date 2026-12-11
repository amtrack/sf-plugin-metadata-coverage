import { expect } from "chai";
import { parseReport } from "../src/metadata-coverage-report.js";

describe("parseReport", () => {
  it("should map the markdown columns to channels", () => {
    const types = parseReport(`
| Metadata Type | Metadata API | Source Tracking | Unlocked Packaging | 2GP | 1GP | ChangeSets | Apex Metadata API |
| ------------- | ------------ | --------------- | ------------------ | --- | --- | ---------- | ----------------- |
| [ApexClass](/docs/x.md#apexclass)            | ✔ | ✔ | ✔             | ✔ | ✔ | ✔ |   |
| [\`BotVersion\`](/docs/x.md#botversion)      | ✔ | ✔ | ✔<sup>1</sup> |   |   |   | ✔ |
`);
    expect(types.ApexClass.channels).to.deep.equal({
      metadataApi: true,
      sourceTracking: true,
      unlockedPackagingWithoutNamespace: true,
      unlockedPackagingWithNamespace: true,
      managedPackaging: true,
      classicManagedPackaging: true,
      classicUnmanagedPackaging: true,
      changeSets: true,
      apexMetadataApi: false,
    });
    expect(types.BotVersion.channels).to.include({
      unlockedPackagingWithoutNamespace: true,
      unlockedPackagingWithNamespace: false,
      managedPackaging: false,
      apexMetadataApi: true,
    });
  });

  it("should fail on an unexpected format", () => {
    expect(() => parseReport("| Foo | Bar |")).to.throw(/Unexpected format/);
    expect(() =>
      parseReport(
        "| Metadata Type | Metadata API | Source Tracking | Unlocked Packaging | 2GP | 1GP | ChangeSets | Apex Metadata API |\n| ApexClass | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |   |"
      )
    ).to.throw(/Unexpected format/);
  });
});
