import { createContext, useContext } from 'react'

// Lets cards and edges reach the page's actions (fold a branch, remove a
// link) without putting callbacks in node data, which would re-render
// every card whenever the page re-renders.
export const TreeActionsContext = createContext(null)

export const useTreeActions = () => useContext(TreeActionsContext)
