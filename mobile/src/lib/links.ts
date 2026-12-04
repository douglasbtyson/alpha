import * as WebBrowser from "expo-web-browser";

/** Opens a web link in an in-app browser (anything that isn't http/https is ignored). */
export function openLink(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  void WebBrowser.openBrowserAsync(url).catch(() => {});
}
