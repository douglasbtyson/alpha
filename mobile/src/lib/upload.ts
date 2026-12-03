/**
 * How the app puts a file from the iPhone into an upload form. No React Native imports, so it is
 * unit-tested.
 */

/**
 * A form part for a file on the iPhone that fetch can send.
 *
 * Since Expo SDK 57, fetch on the iPhone is Expo's. It builds the request body in JavaScript and
 * only takes text, a Blob, or an object with a bytes() method. React Native's usual
 * { uri, name, type } file reference makes it fail with "Unsupported FormDataPart implementation"
 * before anything is sent. So the part has a bytes() that reads the file, and the name and type
 * become the upload's file name and Content-Type.
 *
 * The uri stays for React Native's own fetch (EXPO_PUBLIC_USE_RN_FETCH=1), which streams the file
 * from it. bytes() isn't enumerable, so that fetch doesn't copy a function into its request.
 */
export function filePart(file: { uri: string; name: string; type: string }, readBytes: () => Promise<Uint8Array>): Blob {
  const part = { uri: file.uri, name: file.name, type: file.type };
  Object.defineProperty(part, "bytes", { value: readBytes });
  // FormData's types only allow strings and Blobs; both fetches accept this shape.
  return part as unknown as Blob;
}
