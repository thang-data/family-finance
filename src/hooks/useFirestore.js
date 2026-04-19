import { useState, useEffect, useCallback } from 'react'
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  setDoc,
} from 'firebase/firestore'
import { db } from '../firebase'

export function useCollection(path) {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'))
    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [path])

  const add = useCallback(
    async (item) => {
      await addDoc(collection(db, path), { ...item, createdAt: Date.now() })
    },
    [path]
  )

  const update = useCallback(
    async (id, item) => {
      await updateDoc(doc(db, path, id), item)
    },
    [path]
  )

  const remove = useCallback(
    async (id) => {
      await deleteDoc(doc(db, path, id))
    },
    [path]
  )

  return { data, loading, add, update, remove }
}

export function useSheets() {
  const [sheets, setSheets] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'sheets'), orderBy('createdAt', 'desc')),
      (snap) => {
        setSheets(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
        setLoading(false)
      }
    )
    return unsub
  }, [])

  const addSheet = async (sheet) => {
    await addDoc(collection(db, 'sheets'), { ...sheet, createdAt: Date.now() })
  }

  const updateSheet = async (id, data) => {
    await updateDoc(doc(db, 'sheets', id), data)
  }

  const deleteSheet = async (id) => {
    const rowsSnap = await getDocs(collection(db, `sheets/${id}/rows`))
    for (const r of rowsSnap.docs) {
      await deleteDoc(r.ref)
    }
    await deleteDoc(doc(db, 'sheets', id))
  }

  return { sheets, loading, addSheet, updateSheet, deleteSheet }
}

export function useSheetRows(sheetId) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!sheetId) return
    const q = query(
      collection(db, `sheets/${sheetId}/rows`),
      orderBy('createdAt', 'desc')
    )
    const unsub = onSnapshot(q, (snap) => {
      setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      setLoading(false)
    })
    return unsub
  }, [sheetId])

  const addRow = async (row) => {
    await addDoc(collection(db, `sheets/${sheetId}/rows`), {
      ...row,
      createdAt: Date.now(),
    })
  }

  const updateRow = async (rowId, data) => {
    await updateDoc(doc(db, `sheets/${sheetId}/rows`, rowId), data)
  }

  const deleteRow = async (rowId) => {
    await deleteDoc(doc(db, `sheets/${sheetId}/rows`, rowId))
  }

  return { rows, loading, addRow, updateRow, deleteRow }
}
