import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadCsv, serializeToCsv } from "./csv";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("serializeToCsv", () => {
  it("serializes ordinary headers when there are no rows", () => {
    const csv = serializeToCsv<{ name: string; score: number }>({
      columns: [
        { header: "Name", accessor: (row: { name: string }) => row.name },
        { header: "Score", accessor: (row: { score: number }) => row.score },
      ],
      rows: [],
    });

    expect(csv).toBe("Name,Score");
  });

  it("escapes quoted headers when there are no rows", () => {
    const csv = serializeToCsv({
      columns: [
        {
          header: 'Name, "alias"',
          accessor: (row: { name: string }) => row.name,
        },
      ],
      rows: [],
    });

    expect(csv).toBe('"Name, ""alias"""');
  });

  it("serializes zero columns as an empty string when there are no rows", () => {
    expect(serializeToCsv({ columns: [], rows: [] })).toBe("");
  });

  it("preserves row order and CRLF record separators", () => {
    const csv = serializeToCsv<{ name: string; score: number }>({
      columns: [
        { header: "Name", accessor: (row: { name: string }) => row.name },
        { header: "Score", accessor: (row: { score: number }) => row.score },
      ],
      rows: [
        { name: "Ada", score: 10 },
        { name: "Grace", score: 20 },
      ],
    });

    expect(csv).toBe("Name,Score\r\nAda,10\r\nGrace,20");
  });
});

describe("downloadCsv", () => {
  function stubObjectUrls() {
    const createObjectURL = vi.fn(() => "blob:csv-test");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    return { createObjectURL, revokeObjectURL };
  }

  it("returns false when the DOM is unavailable", () => {
    vi.stubGlobal("document", undefined);
    const { createObjectURL, revokeObjectURL } = stubObjectUrls();

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      false,
    );
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("returns false when anchor creation fails", () => {
    const { createObjectURL, revokeObjectURL } = stubObjectUrls();
    vi.spyOn(document, "createElement").mockImplementation(() => {
      throw new Error("DOM unavailable");
    });

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      false,
    );
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it("revokes the object URL when appending the anchor fails", () => {
    const { createObjectURL, revokeObjectURL } = stubObjectUrls();
    vi.spyOn(document.body, "appendChild").mockImplementation(() => {
      throw new Error("append failed");
    });

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      false,
    );
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv-test");
    expect(document.body.childElementCount).toBe(0);
  });

  it("removes the anchor and revokes the object URL when clicking fails", () => {
    const { revokeObjectURL } = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("click failed");
    });

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      false,
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv-test");
    expect(document.body.childElementCount).toBe(0);
  });

  it("retries anchor removal and revokes the URL if removal throws", () => {
    const { revokeObjectURL } = stubObjectUrls();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    const removeChild = vi
      .spyOn(document.body, "removeChild")
      .mockImplementationOnce(() => {
        throw new Error("remove failed");
      });

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      false,
    );
    expect(removeChild).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv-test");
    expect(document.body.childElementCount).toBe(0);
  });

  it("downloads successfully, removes its anchor, and revokes the URL", () => {
    const { revokeObjectURL } = stubObjectUrls();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);

    expect(downloadCsv({ filename: "scores.csv", content: "score\n1" })).toBe(
      true,
    );
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:csv-test");
    expect(document.body.childElementCount).toBe(0);
  });
});
