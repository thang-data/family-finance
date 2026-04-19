import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'

export async function logActivity(action, details = '') {
  try {
    const user = auth.currentUser
    if (!user) return
    await addDoc(collection(db, 'activity_logs'), {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || '',
      photoURL: user.photoURL || '',
      action,
      details: typeof details === 'string' ? details : JSON.stringify(details),
      createdAt: serverTimestamp(),
      timestamp: Date.now(),
    })
  } catch (err) {
    console.warn('Log activity failed:', err)
  }
}
