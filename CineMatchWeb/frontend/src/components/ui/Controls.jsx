import styles from './Controls.module.css'

export function Button({
  as: Element = 'button',
  variant = 'primary',
  className = '',
  ...props
}) {
  return (
    <Element
      type={Element === 'button' ? 'button' : undefined}
      className={`${styles.button} ${styles[variant]} ${className}`}
      {...props}
    />
  )
}

export function IconButton({ label, children, ...props }) {
  return (
    <Button variant="icon" aria-label={label} title={label} {...props}>
      {children}
    </Button>
  )
}

export function Input({ label, ...props }) {
  return (
    <label className={styles.field}>
      {label}
      <input className={styles.input} {...props} />
    </label>
  )
}

export function Badge({ children }) {
  return <span className={styles.badge}>{children}</span>
}
