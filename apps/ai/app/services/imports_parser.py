import re

def parse_imports(content: str, language: str) -> list[str]:
    """
    Scans source code content and extracts module/file import references
    based on the language conventions.
    """
    imports = []
    
    if not content:
        return imports
        
    language = (language or "").lower()

    if language in ["typescript", "javascript", "tsx", "jsx"]:
        # Match ES6 imports: import default, { named } from 'module'
        # Match dynamic imports: import('module')
        # Match CommonJS: require('module')
        es6_pattern = r"(?:import\s+(?:.*?from\s+)?['\"]([^'\"]+)['\"]|import\(['\"]([^'\"]+)['\"]\)|require\(['\"]([^'\"]+)['\"]\))"
        for match in re.finditer(es6_pattern, content):
            val = match.group(1) or match.group(2) or match.group(3)
            if val and not val.startswith("node:"):
                imports.append(val)
                
    elif language == "python":
        # Match 'import module', 'import module1, module2', 'from module import symbol'
        for line in content.split("\n"):
            line = line.strip()
            # Ignore comments
            if line.startswith("#"):
                continue
            if line.startswith("import "):
                parts = line[7:].split(",")
                for p in parts:
                    clean_part = p.strip().split(" ")[0].strip()
                    if clean_part:
                        imports.append(clean_part)
            elif line.startswith("from ") and " import " in line:
                parts = line.split(" import ")
                clean_module = parts[0][5:].strip()
                if clean_module:
                    imports.append(clean_module)
                    
    elif language == "go":
        # Match single imports and parenthesized imports
        in_import_block = False
        for line in content.split("\n"):
            line = line.strip()
            # Ignore comments
            if line.startswith("//") or line.startswith("/*"):
                continue
                
            if line.startswith("import ("):
                in_import_block = True
                continue
            elif in_import_block and line == ")":
                in_import_block = False
                continue
                
            if in_import_block:
                m = re.search(r'"([^"]+)"', line)
                if m:
                    imports.append(m.group(1))
            elif line.startswith("import "):
                m = re.search(r'"([^"]+)"', line)
                if m:
                    imports.append(m.group(1))
                    
    elif language == "rust":
        # Match 'use crate::module;' or 'use std::collections::HashMap;'
        pattern = r"use\s+([^;]+);"
        for match in re.finditer(pattern, content):
            val = match.group(1).strip()
            # Handle nested Rust imports: 'use a::b::{c, d};'
            nested_match = re.search(r"([\w_:]+)::\{(.*?)\}", val)
            if nested_match:
                prefix = nested_match.group(1)
                suffixes = [s.strip() for s in nested_match.group(2).split(",")]
                for s in suffixes:
                    if s:
                        imports.append(f"{prefix}::{s}")
            else:
                imports.append(val)
                
    elif language == "java":
        # Match 'import java.util.List;' or 'import static x.y.z;'
        pattern = r"import\s+(?:static\s+)?([\w\.]+);"
        for match in re.finditer(pattern, content):
            imports.append(match.group(1))
            
    # Clean duplicates and return
    return list(set(imports))
