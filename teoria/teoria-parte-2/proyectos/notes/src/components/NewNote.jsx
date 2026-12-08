import { useState } from "react";

const NewNote = ({ addNote }) => {
  const [note, setNote] = useState("");

  const handleNewNote = (e) => {
    setNote(e.target.value);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    addNote(note);
    setNote("");
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        value={note}
        onChange={handleNewNote}
      />
      <button type="submit">Save</button>
    </form>
  );
};

export default NewNote;
