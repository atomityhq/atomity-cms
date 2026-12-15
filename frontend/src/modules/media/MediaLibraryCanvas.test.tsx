// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Media } from "@/types/media";
import { listMedia, uploadMedia } from "./api";
import { MediaLibraryCanvas } from "./MediaLibraryCanvas";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/components/ui/Toast", () => ({ useToast: () => toast }));
vi.mock("./api", () => ({ listMedia: vi.fn(), uploadMedia: vi.fn() }));

afterEach(cleanup);

function deferredUpload(filename: string) {
  const file = new File([filename], filename, { type: "image/png" });
  const { promise, resolve, reject } = Promise.withResolvers<Media>();
  const image: Media = {
    id: filename,
    url: `/media/${filename}`,
    originalFilename: file.name,
    contentType: file.type,
    sizeBytes: file.size,
    width: 1,
    height: 1,
    altText: "",
    usageCount: 0,
    createdAt: "2026-12-10T00:00:00Z",
  };
  return { file, promise, succeed: () => resolve(image), reject };
}

it("counts overlapping uploads through out-of-order completion and returns to zero", async () => {
  const first = deferredUpload("first.png");
  const queued = deferredUpload("queued.png");
  const laterBatch = deferredUpload("later-batch.png");
  const nextBatch = deferredUpload("next-batch.png");

  vi.mocked(listMedia).mockResolvedValue([]);
  vi.mocked(uploadMedia)
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(laterBatch.promise)
    .mockReturnValueOnce(queued.promise)
    .mockReturnValueOnce(nextBatch.promise);

  const { findByText, getByRole } = render(<MediaLibraryCanvas />);
  await findByText("No images yet");
  const uploadButton = getByRole("button", { name: "Upload" });
  const mediaHeading = getByRole("heading", { name: "Media" });
  const dropFiles = (...files: File[]) => fireEvent.drop(mediaHeading, { dataTransfer: { files } });
  const expectUploading = (count: number) => {
    expect(getByRole("button", { name: `Uploading ${count}…` })).toBe(uploadButton);
    expect(uploadButton).toHaveProperty("disabled", true);
  };

  dropFiles(first.file, queued.file);
  expect(uploadMedia).toHaveBeenCalledExactlyOnceWith(first.file);
  expectUploading(2);

  dropFiles(laterBatch.file);
  expect(uploadMedia).toHaveBeenNthCalledWith(2, laterBatch.file);
  expectUploading(3);

  await act(async () => {
    laterBatch.succeed();
  });
  expect(uploadMedia).toHaveBeenCalledTimes(2);
  expectUploading(2);

  await act(async () => {
    first.reject(new Error("Could not upload first.png"));
  });
  expect(toast.error).toHaveBeenCalledWith("Could not upload first.png");
  expect(uploadMedia).toHaveBeenNthCalledWith(3, queued.file);
  expectUploading(1);

  await act(async () => {
    queued.succeed();
  });
  expect(toast.success).toHaveBeenCalledTimes(2);
  expect(getByRole("button", { name: "Upload" })).toBe(uploadButton);
  expect(uploadButton).toHaveProperty("disabled", false);

  dropFiles(nextBatch.file);
  expect(uploadMedia).toHaveBeenNthCalledWith(4, nextBatch.file);
  expectUploading(1);

  await act(async () => {
    nextBatch.succeed();
  });
  expect(getByRole("button", { name: "Upload" })).toBe(uploadButton);
  expect(uploadButton).toHaveProperty("disabled", false);
});

describe("drop overlay", () => {
  const OVERLAY = "Drop images to upload";
  const cat: Media = {
    id: "cat",
    url: "/media/cat.png",
    originalFilename: "cat.png",
    contentType: "image/png",
    sizeBytes: 2048,
    width: 640,
    height: 480,
    altText: "A cat",
    usageCount: 0,
    createdAt: "2026-12-01T10:00:00Z",
  };
  const dog: Media = { ...cat, id: "dog", url: "/media/dog.png", originalFilename: "dog.png", altText: "A dog" };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listMedia).mockResolvedValue([cat, dog]);
    vi.mocked(uploadMedia).mockResolvedValue(cat);
  });

  /**
   * A file dragged from the desktop. jsdom has no DragEvent, so `relatedTarget` would be dropped; these tests
   * only depend on which element each event is fired at, which jsdom handles like a browser.
   */
  const dataTransfer = (files: File[] = []) => ({ dataTransfer: { types: ["Files"], files } });

  /** The pointer enters the page from outside, onto `element`. */
  const enter = (element: Element) => {
    fireEvent.dragEnter(element, dataTransfer());
    fireEvent.dragOver(element, dataTransfer());
  };

  /** The browser's order when the pointer moves between elements: dragenter on the new one, then dragleave on the old one. */
  const move = (from: Element, to: Element) => {
    fireEvent.dragEnter(to, dataTransfer());
    fireEvent.dragLeave(from, dataTransfer());
  };

  const overlayShown = () => screen.queryByText(OVERLAY) !== null;

  async function renderLibrary() {
    const outside = document.createElement("nav");
    document.body.append(outside);
    render(<MediaLibraryCanvas />);
    const catCard = (await screen.findByAltText("A cat")).closest("button")!;
    const dogCard = screen.getByAltText("A dog").closest("button")!;
    const search = screen.getByRole("searchbox", { name: "Search images" });
    return { catCard, dogCard, search, outside };
  }

  it("shows the overlay while a file is dragged over the page", async () => {
    const { catCard } = await renderLibrary();
    enter(catCard);
    expect(overlayShown()).toBe(true);
  });

  it("keeps the overlay while the pointer crosses two elements, and hides it when the drag leaves the page", async () => {
    const { catCard, dogCard, search, outside } = await renderLibrary();
    enter(catCard);
    move(catCard, dogCard);
    expect(overlayShown()).toBe(true);
    move(dogCard, search);
    expect(overlayShown()).toBe(true);
    move(search, outside);
    expect(overlayShown()).toBe(false);
  });

  it("keeps the overlay when the pointer moves onto an element inside a card", async () => {
    const { catCard } = await renderLibrary();
    enter(catCard);
    move(catCard, screen.getByAltText("A cat"));
    expect(overlayShown()).toBe(true);
  });

  it("hides the overlay when the drag leaves the window or is cancelled over a card", async () => {
    const { catCard } = await renderLibrary();
    enter(catCard);
    fireEvent.dragLeave(catCard, dataTransfer());
    expect(overlayShown()).toBe(false);
  });

  it("hides the overlay and uploads the file on drop, and the next drag starts fresh", async () => {
    const { catCard } = await renderLibrary();
    const file = new File(["png"], "bird.png", { type: "image/png" });
    enter(catCard);
    await act(async () => {
      fireEvent.drop(catCard, dataTransfer([file]));
    });
    expect(overlayShown()).toBe(false);
    expect(uploadMedia).toHaveBeenCalledWith(file);

    enter(catCard);
    expect(overlayShown()).toBe(true);
    fireEvent.dragLeave(catCard, dataTransfer());
    expect(overlayShown()).toBe(false);
  });
});
