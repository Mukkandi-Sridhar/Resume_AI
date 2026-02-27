import React, { InputHTMLAttributes, forwardRef, ReactNode } from 'react';
import styles from './Input.module.css';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    icon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
    ({ className = '', label, error, icon, required, ...props }, ref) => {
        return (
            <div className={styles.inputWrapper}>
                {label && (
                    <label className={styles.label}>
                        {label}
                        {required && <span className="text-red-500 ml-1">*</span>}
                    </label>
                )}
                <div className={styles.inputContainer}>
                    {icon && <div className={styles.icon}>{icon}</div>}
                    <input
                        ref={ref}
                        className={`
              ${styles.input}
              ${icon ? styles.inputWithIcon : ''}
              ${error ? styles.inputError : ''}
              ${className}
            `}
                        {...props}
                    />
                </div>
                {error && <p className={styles.errorText}>{error}</p>}
            </div>
        );
    }
);

Input.displayName = 'Input';
