#!/usr/bin/env python3
import os
import sys
import argparse

DEFAULT_EXTENSIONS = {'.tsx', '.ts', '.jsx', '.js', '.css', '.html', '.md'}

def replace_font_bold(target_dir: str, extensions: set, dry_run: bool = False):
    total_files_modified = 0
    total_occurrences_replaced = 0

    if not os.path.exists(target_dir):
        print(f"Error: Target directory '{target_dir}' does not exist.")
        sys.exit(1)

    print(f"Scanning directory '{target_dir}'...")
    if dry_run:
        print("[DRY RUN MODE - No files will be modified]\n")

    for root, _, files in os.walk(target_dir):
        for file in files:
            ext = os.path.splitext(file)[1].lower()
            if ext in extensions:
                file_path = os.path.join(root, file)
                try:
                    with open(file_path, 'r', encoding='utf-8') as f:
                        content = f.read()

                    count = content.count('font-bold')
                    if count > 0:
                        new_content = content.replace('font-bold', 'font-semibold')
                        total_files_modified += 1
                        total_occurrences_replaced += count

                        rel_path = os.path.relpath(file_path, target_dir)
                        print(f"  - {rel_path}: {count} instance(s)")

                        if not dry_run:
                            with open(file_path, 'w', encoding='utf-8') as f:
                                f.write(new_content)
                except Exception as e:
                    print(f"Error processing {file_path}: {e}")

    print("\nSummary:")
    print(f"  Files modified: {total_files_modified}")
    print(f"  Instances replaced: {total_occurrences_replaced}")

def main():
    parser = argparse.ArgumentParser(description="Replace 'font-bold' with 'font-semibold' across source files.")
    parser.add_argument('path', nargs='?', default='./src', help="Target directory (default: ./src)")
    parser.add_argument('--dry-run', action='store_true', help="Preview replacements without modifying files")
    args = parser.parse_args()

    replace_font_bold(args.path, DEFAULT_EXTENSIONS, dry_run=args.dry_run)

if __name__ == '__main__':
    main()
