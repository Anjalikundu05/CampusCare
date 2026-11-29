module.exports = {
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        surface: "var(--surface)",
        border: "var(--border)",
        text: "var(--text)",
        "muted-text": "var(--muted-text)",
        primary: "var(--primary)",
        "primary-soft": "var(--primary-soft)",
        danger: "var(--danger)",
        warning: "var(--warning)",
        success: "var(--success)",
      },
      borderRadius: {
        card: "var(--radius)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        float: "var(--shadow-float)",
      },
    },
  },
};
