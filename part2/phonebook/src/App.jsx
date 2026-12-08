// Importamos los hooks de React necesarios:
// - useState: para manejar estados reactivos (datos, inputs, notificaciones, filtros)
// - useEffect: para ejecutar efectos secundarios (cargar datos iniciales y filtrar)
// - useRef: para guardar el ID del temporizador de notificaciones sin provocar re-renders
import { useState, useEffect, useRef } from "react"; // [CAMBIO] Se consolidó useRef en la misma importación de React

// Importamos los componentes hijos que dividen la interfaz de la agenda
import SearchFilter from "./components/SearchFilter";
import PersonForm from "./components/PersonForm";
import Persons from "./components/Persons";
import Notification from "./components/Notification";

// Importamos el servicio que encapsula las peticiones HTTP (GET, POST, PUT, DELETE) con Axios
import phoneService from "./services/phonebook";

function App() {
  // Lista completa de contactos obtenida desde el backend
  const [persons, setPersons] = useState([]);

  // Lista resultante tras aplicar el filtro de búsqueda
  const [filteredPersons, setFilteredPersons] = useState([]);

  // Valores controlados de los inputs del formulario
  const [newName, setNewName] = useState("");
  const [newPhoneNumber, setNewPhoneNumber] = useState("");

  // Texto actual escrito en el buscador
  const [searchQuery, setSearchQuery] = useState("");

  // Texto de la notificación actual (null significa que no se muestra)
  const [notification, setNotification] = useState(null);

  // Clase CSS adicional para el estilo de la notificación ("notification-success", "notification-error", etc.)
  const [notificationType, setNotificationType] = useState(""); // [CAMBIO] Inicializado como string vacío para coincidir con Notification.jsx ("notification-container " + type)

  // Referencia mutable para almacenar el timeout activo y poder cancelarlo si llega otra notificación
  const timeoutRef = useRef(null);

  // [AÑADIDO] Helper centralizado para mostrar notificaciones y limpiar timers anteriores
  const notify = (message, type) => {
    // Si ya había un temporizador corriendo, lo cancelamos para que no borre la nueva notificación antes de tiempo
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    // Mostramos el mensaje y asignamos su tipo
    setNotification(message);
    setNotificationType(type);

    // Programamos que la notificación desaparezca automáticamente tras 4 segundos (4000 ms)
    timeoutRef.current = setTimeout(() => {
      setNotification(null);
      setNotificationType("");
    }, 4000);
  };

  // Efecto inicial: se ejecuta una sola vez al montar el componente ([])
  // Pide todos los contactos al backend y actualiza el estado `persons`
  useEffect(() => {
    phoneService
      .getAll()
      .then((initialPersons) => {
        // [CAMBIO] Garantiza que persons sea un array para evitar que .map rompa si llega algo distinto
        setPersons(Array.isArray(initialPersons) ? initialPersons : []);
      })
      .catch((error) => {
        console.error("Error loading persons:", error);
        setPersons([]);
      });
  }, []);

  // Efecto de filtrado: se ejecuta cada vez que cambian `persons` o `searchQuery`
  useEffect(() => {
    // Solo filtra si el usuario escribió más de 2 caracteres (ignorando espacios extremos)
    if (searchQuery.trim().length > 2) {
      const results = persons.filter((person) =>
        person.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      );
      setFilteredPersons(results);
    } else {
      // Si hay 2 caracteres o menos, muestra todos los contactos
      setFilteredPersons(persons);
    }
  }, [persons, searchQuery]);

  // Manejadores de eventos para actualizar los estados de los inputs y el filtro
  const handleName = (event) => setNewName(event.target.value);

  const handlePhoneNumber = (event) => setNewPhoneNumber(event.target.value);

  const handleFilter = (event) => setSearchQuery(event.target.value);

  // Manejador principal al enviar el formulario (crear un contacto nuevo o actualizar uno existente)
  const handleNewName = (event) => {
    // Evita que el formulario recargue la página al hacer submit
    event.preventDefault();

    // [AÑADIDO] Recorta espacios accidentales al inicio/final antes de validar o enviar
    const trimmedName = newName.trim();
    const trimmedPhoneNumber = newPhoneNumber.trim();

    // Si alguno de los campos queda vacío tras recortar espacios, no continúa
    if (trimmedName.length === 0 || trimmedPhoneNumber.length === 0) {
      return;
    }

    // Busca si ya existe una persona con el mismo nombre (sin distinguir mayúsculas/minúsculas)
    const personIsAlreadyExisted = persons.find(
      (person) => person.name.toLowerCase() === trimmedName.toLowerCase(),
    );

    // Busca si ya existe un contacto con exactamente ese número
    const phoneNumberIsAlreadyExisted = persons.find(
      (person) => person.number === trimmedPhoneNumber,
    );

    // Caso 1: El nombre ya existe en la agenda
    if (personIsAlreadyExisted) {
      // Pide confirmación al usuario para reemplazar el número anterior
      if (
        window.confirm(
          `${personIsAlreadyExisted.name} is already added to phonebook, replace the old number with a new one?`,
        )
      ) {
        // Construye el objeto actualizado conservando el resto de propiedades y su id
        const updatedPersonPhoneObject = {
          ...personIsAlreadyExisted,
          name: trimmedName,
          number: trimmedPhoneNumber, // [CAMBIO] Nombre de variable corregido de mewPersonPhoneObject a updatedPersonPhoneObject
        };

        // Envía la actualización (PUT) al backend
        phoneService
          .update(personIsAlreadyExisted.id, updatedPersonPhoneObject)
          .then((returnedPerson) => {
            // Reemplaza solo el contacto actualizado dentro del arreglo `persons`
            setPersons(
              persons.map((person) =>
                person.id !== personIsAlreadyExisted.id
                  ? person
                  : returnedPerson,
              ),
            );
            notify(`Updated ${returnedPerson.name}`, "notification-success"); // [AÑADIDO] Notificación de éxito al actualizar
            // Limpia los campos del formulario
            setNewName("");
            setNewPhoneNumber("");
          })
          .catch((error) => {
            // [CAMBIO] Distingue un 404 real de errores de validación (400) u otros errores del servidor
            if (error.response && error.response.status === 404) {
              notify(
                `Information of ${personIsAlreadyExisted.name} has already been removed from server`,
                "notification-error",
              );
              // Quita de la lista local el registro que ya no existe en el servidor
              setPersons(
                persons.filter(
                  (person) => person.id !== personIsAlreadyExisted.id,
                ),
              );
            } else {
              // Muestra el mensaje de validación de Mongoose/Express o un mensaje alternativo
              const validationOrServerError =
                error.response?.data?.error ||
                error.message ||
                "Error updating contact";
              notify(validationOrServerError, "notification-error");
            }
          });
        return;
      }

      // Si el usuario cancela el window.confirm, avisa con una notificación de advertencia
      notify(
        `${personIsAlreadyExisted.name} is already added to phonebook`,
        "notification-warning",
      );
      return;
    }

    // Caso 2: El número ya pertenece a otro contacto
    if (phoneNumberIsAlreadyExisted) {
      notify(
        `${trimmedPhoneNumber} is already added to phonebook`,
        "notification-warning",
      );
      return;
    }

    // Caso 3: Es un contacto nuevo -> preparamos el objeto y hacemos POST
    const personObject = {
      name: trimmedName,
      number: trimmedPhoneNumber,
    };

    phoneService
      .create(personObject)
      .then((returnedPerson) => {
        // Agrega el contacto guardado (con su id generado por MongoDB) al estado
        setPersons(persons.concat(returnedPerson));
        notify(`Added ${returnedPerson.name}`, "notification-success");
        // Limpia los inputs
        setNewName("");
        setNewPhoneNumber("");
      })
      .catch((error) => {
        // [CAMBIO] Lee error.response.data.error enviado por Mongoose/Express en validaciones (3.19 y 3.20)
        const errorMessage =
          error.response?.data?.error ||
          error.message ||
          "Error saving contact";
        notify(errorMessage, "notification-error");
      });
  };

  // Manejador para eliminar un contacto por su ID
  const handleDelete = (id, name) => {
    if (window.confirm(`Delete ${name}`)) {
      phoneService
        .remove(id)
        .then(() => {
          // Filtra fuera del estado el contacto eliminado
          setPersons(persons.filter((person) => person.id !== id));
          notify(`Deleted ${name}`, "notification-success"); // [AÑADIDO] Notificación al eliminar
        })
        .catch((error) => {
          // [CAMBIO] Solo muestra "removed from server" si el status es 404; en otros fallos muestra el error real
          if (error.response && error.response.status === 404) {
            notify(
              `Information of ${name} has already been removed from server`,
              "notification-error",
            );
            setPersons(persons.filter((person) => person.id !== id));
          } else {
            const errorMessage =
              error.response?.data?.error ||
              error.message ||
              "Error deleting contact";
            notify(errorMessage, "notification-error");
          }
        });
    }
  };

  // Renderizado de la interfaz:
  // - Notification: muestra mensajes de éxito, advertencia o error
  // - SearchFilter: input para filtrar contactos por nombre
  // - PersonForm: formulario para agregar o actualizar contactos
  // - Persons: listado de contactos filtrados con botón para eliminar
  return (
    <div>
      <h2>Phonebook</h2>
      <Notification type={notificationType} message={notification} />
      <SearchFilter searchQuery={searchQuery} handleFilter={handleFilter} />
      <br />

      <PersonForm
        handleNewName={handleNewName}
        newName={newName}
        handleName={handleName}
        newPhoneNumber={newPhoneNumber}
        handlePhoneNumber={handlePhoneNumber}
      />

      <br />
      <h2>Numbers</h2>
      <Persons
        personsToShow={filteredPersons}
        searchQuery={searchQuery}
        handleDelete={handleDelete}
      />
    </div>
  );
}

export default App;
