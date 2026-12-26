// A stand-in for expo-router: this page never goes anywhere.
export const router = { push() {}, replace() {}, back() {}, canGoBack: () => false, navigate() {}, dismissAll() {}, canDismiss: () => false };
export const useRouter = () => router;
export const usePathname = () => "/settings";
export const useNavigation = () => ({ addListener: () => () => {}, setOptions() {}, isFocused: () => true });
export const useFocusEffect = () => {};
export const useIsFocused = () => true;
export const useLocalSearchParams = () => ({});
