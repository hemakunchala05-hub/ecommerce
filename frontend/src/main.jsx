import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import App from "./App.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-center"
        toastOptions={{
          className: "font-sans text-sm",
          style: {
            background: "#fffdf9",
            color: "#2c2622",
            border: "1px solid #ddd4c8",
          },
        }}
      />
    </BrowserRouter>
  </StrictMode>
);
