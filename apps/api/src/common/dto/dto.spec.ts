import { describe, it, expect } from '@jest/globals';
// A central file to test DTOs simply to initialize them and get coverage
import {
  CreateUploadInput,
  GetUploadUrlInput,
} from '../../uploads/dto/create-upload.input.js';
import { UpdateUploadInput } from '../../uploads/dto/update-upload.input.js';
import { CreateProjectInput } from '../../projects/dto/create-project.input.js';
import { RenameProjectInput } from '../../projects/dto/rename-project.input.js';
import { UpdateProjectInput } from '../../projects/dto/update-project.input.js';
import { CreateFolderInput } from '../../folders/dto/create-folder.input.js';
import { RenameFolderInput } from '../../folders/dto/rename-folder.input.js';
import { UpdateFolderInput } from '../../folders/dto/update-folder.input.js';

describe('DTOs coverage', () => {
  it('should initialize CreateUploadInput', () => {
    const dto = new CreateUploadInput();
    expect(dto).toBeDefined();
  });
  it('should initialize GetUploadUrlInput', () => {
    const dto = new GetUploadUrlInput();
    expect(dto).toBeDefined();
  });
  it('should initialize UpdateUploadInput', () => {
    const dto = new UpdateUploadInput();
    expect(dto).toBeDefined();
  });

  it('should initialize CreateProjectInput', () => {
    const dto = new CreateProjectInput();
    expect(dto).toBeDefined();
  });
  it('should initialize RenameProjectInput', () => {
    const dto = new RenameProjectInput();
    expect(dto).toBeDefined();
  });
  it('should initialize UpdateProjectInput', () => {
    const dto = new UpdateProjectInput();
    expect(dto).toBeDefined();
  });

  it('should initialize CreateFolderInput', () => {
    const dto = new CreateFolderInput();
    expect(dto).toBeDefined();
  });
  it('should initialize RenameFolderInput', () => {
    const dto = new RenameFolderInput();
    expect(dto).toBeDefined();
  });
  it('should initialize UpdateFolderInput', () => {
    const dto = new UpdateFolderInput();
    expect(dto).toBeDefined();
  });
});
