using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Categories;

public sealed class Category : SoftDeletableAggregateRoot<Guid>
{
    public const int NameMaxLength = 100;
    public const int DescriptionMaxLength = 500;

    public string Name { get; private set; } = null!;
    public string? Description { get; private set; }
    public Guid? ParentId { get; private set; }

    private Category() { }

    private Category(Guid id, string name, string? description) : base(id)
    {
        Name = name;
        Description = description;
    }

    public static Category Create(string name, string? description = null, Guid? parentId = null)
    {
        var category = new Category(Guid.NewGuid(), ValidateName(name), ValidateDescription(description));
        category.ChangeParent(parentId);
        return category;
    }

    public void Update(string name, string? description)
    {
        Name = ValidateName(name);
        Description = ValidateDescription(description);
    }

    public void ChangeParent(Guid? parentId)
    {
        if (parentId == Guid.Empty)
            parentId = null;

        if (parentId == Id)
            throw new DomainException(CategoryErrors.SelfParent, "Bir kategori kendisinin üst kategorisi olamaz.");

        ParentId = parentId;
    }

    private static string ValidateName(string name) =>
        Guard.NotEmpty(name, CategoryErrors.InvalidName, "Kategori adı boş olamaz.", NameMaxLength);

    private static string? ValidateDescription(string? description) =>
        Guard.Optional(description, DescriptionMaxLength, CategoryErrors.InvalidDescription,
            $"Kategori açıklaması en fazla {DescriptionMaxLength} karakter olabilir.");
}

public static class CategoryErrors
{
    public const string InvalidName = "Category.InvalidName";
    public const string InvalidDescription = "Category.InvalidDescription";
    public const string SelfParent = "Category.SelfParent";
    public const string CircularHierarchy = "Category.CircularHierarchy";
}
