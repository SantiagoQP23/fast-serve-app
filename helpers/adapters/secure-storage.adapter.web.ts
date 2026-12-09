/**
 * Web version of SecureStorageAdapter: expo-secure-store has no browser
 * implementation, so the session token is kept in localStorage
 * (plans/app-en-web.md decision 7). Metro picks this file on web.
 */
export class SecureStorageAdapter {
  static async setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      console.log("Failed to save data", error);
    }
  }

  static async getItem(key: string) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      console.log("Failed to get data", error);
      return null;
    }
  }

  static async removeItem(key: string) {
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      console.log("Failed to delete data", error);
    }
  }
}
