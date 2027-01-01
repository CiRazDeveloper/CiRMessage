import { createContext, useContext } from "react";

/** Filled by Home.jsx with the function that opens the profile of a user. */
export const ProfileContext = createContext(null);

/** @returns {Function} Receives a user with _id and opens their profile. */
export const useOpenProfile = () => useContext(ProfileContext);
