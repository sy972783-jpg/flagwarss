export function getUserId() {
    try {
        let id = localStorage.getItem('uid');
        if (!id) {
            id = 'user_' + crypto.randomUUID().slice(0, 8);
            localStorage.setItem('uid', id);
        }
        return id;
    } catch {
        return 'user_' + Math.random().toString(36).slice(2, 10);
    }
}